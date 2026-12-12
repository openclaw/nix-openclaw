import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { lockJobs, materializeRows } from "./runtime-plugin-locks/workers.mjs";

async function fixture(t, jobs = 4) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "lock-workers-"));
  const sockets = new Set(), started = new Set(), probes = [];
  const barriers = [], failures = [];
  let probeReady;
  const ready = new Promise(resolve => { probeReady = resolve; });
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
    createInterface({ input: socket }).once("line", (line) => {
      const message = JSON.parse(line);
      if (message.probe) {
        probes.push(message);
        probeReady(message.probe);
        socket.end("ready\n");
        failures.splice(0).forEach(peer => peer.end("ready\n"));
      } else if (message.fail) {
        if (probes.length) socket.end("ready\n");
        else failures.push(socket);
      } else {
        started.add(message.started);
        barriers.push(socket);
        if (started.size === message.expected) barriers.splice(0).forEach(peer => peer.end("go\n"));
      }
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    for (const { group } of probes) {
      try { process.kill(-group, "SIGKILL"); }
      catch (error) { if (error.code !== "ESRCH") throw error; }
    }
    const closed = once(server, "close");
    server.close();
    for (const socket of sockets) socket.destroy();
    await closed;
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const file = path.join(directory, "worker.mjs");
  fs.writeFileSync(file, `
import { once } from "node:events";
import net from "node:net";
import { run } from ${JSON.stringify(new URL("./runtime-plugin-locks/io.mjs", import.meta.url).href)};
const [{ rows, port, barrierSize }] = await once(process, "message");
async function exchange(message) {
  const socket = net.createConnection(port, "127.0.0.1");
  await once(socket, "connect");
  socket.write(JSON.stringify(message) + "\\n");
  await once(socket, "data");
  socket.destroy();
}
if (rows.includes("fail") || rows.includes("exit")) {
  await exchange({ fail: true });
  process.exit(rows.includes("fail") ? 1 : 0);
}
if (rows.includes("block") || rows.includes("orphan")) {
  run(process.execPath, ["-e", \`
    const socket = require("node:net").createConnection(Number(process.argv[1]), "127.0.0.1");
    socket.on("connect", () => socket.write(JSON.stringify({ probe: process.pid, group: process.ppid }) + "\\\\n"));
    socket.once("data", () => {
      socket.destroy();
      if (process.argv[2] === "orphan") process.kill(process.ppid, "SIGKILL");
      setInterval(() => {}, 1000);
    });
  \`, String(port), rows.includes("orphan") ? "orphan" : "block"]);
} else {
  // The coordinator releases these peers only after every worker has started.
  await exchange({ started: process.pid, expected: barrierSize });
  process.send({
    results: rows.map(id => ({ lock: { id }, supported: { id } })),
    generatedFiles: rows.map(id => [id + ".package-lock.json", JSON.stringify({ id })]),
  }, () => process.disconnect());
}
`);
  return {
    jobs, workerUrl: pathToFileURL(file),
    workerData: { directory, port: server.address().port, barrierSize: jobs },
    started, probes, ready,
  };
}

function canonical(batches) {
  return {
    results: batches.flatMap(batch => batch.results).sort((a, b) => a.lock.id - b.lock.id),
    generatedFiles: batches.flatMap(batch => batch.generatedFiles).sort(([a], [b]) => a.localeCompare(b)),
  };
}

function assertStopped(pid) {
  let state = "";
  try { state = execFileSync("ps", ["-p", String(pid), "-o", "stat="], { encoding: "utf8" }).trim(); }
  catch (error) { if (error.status !== 1) throw error; }
  assert.ok(state === "" || state.startsWith("Z"), `probe ${pid} still running: ${state}`);
}

test("parallel and serial materializers produce identical rows and sidecar bytes", { timeout: 5000 }, async (t) => {
  const rows = Array.from({ length: 17 }, (_, index) => index);
  const parallel = await fixture(t);
  assert.deepEqual(canonical(await materializeRows(rows, parallel)),
    canonical(await materializeRows(rows, await fixture(t, 1))));
  assert.equal(parallel.started.size, 4);
});

test("empty and short catalogs create at most one worker per row", async (t) => {
  assert.deepEqual(await materializeRows([], await fixture(t)), []);
  const options = await fixture(t);
  options.workerData.barrierSize = 2;
  assert.equal((await materializeRows([0, 1], options)).length, 2);
  assert.equal(options.started.size, 2);
});

for (const row of ["fail", "exit"]) {
  test(`worker ${row} cancels a real synchronous subprocess in its sibling`, { timeout: 5000 }, async (t) => {
    const options = await fixture(t, 2);
    await assert.rejects(materializeRows([row, "block"], options), /without a complete result/);
    assertStopped(options.probes[0].probe);
  });
}

test("job count is explicitly bounded before starting Nix", () => {
  assert.equal(lockJobs(), 4);
  for (const value of ["1", "4", "8"]) assert.equal(lockJobs(value), Number(value));
  for (const value of ["", "0", "9", "2.5", "-1", "abc"]) {
    assert.throws(() => lockJobs(value), /must be an integer/);
  }
});

test("a killed worker's surviving probe group is cancelled", { timeout: 5000 }, async (t) => {
  const options = await fixture(t, 1);
  await assert.rejects(materializeRows(["orphan"], options), /exited SIGKILL/);
  assertStopped(options.probes[0].probe);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  test(`parent ${signal} cancels detached worker probes`, { timeout: 5000 }, async (t) => {
    const options = await fixture(t, 1);
    const file = path.join(options.workerData.directory, "parent.mjs");
    fs.writeFileSync(file, `
      import { materializeRows } from ${JSON.stringify(new URL("./runtime-plugin-locks/workers.mjs", import.meta.url).href)};
      await materializeRows(["block"], {
        jobs: 1, workerData: ${JSON.stringify(options.workerData)},
        workerUrl: new URL(${JSON.stringify(options.workerUrl.href)}),
      });
    `);
    const parent = spawn(process.execPath, [file], { stdio: "ignore" });
    t.after(() => { if (parent.exitCode === null && parent.signalCode === null) parent.kill("SIGTERM"); });
    const closed = once(parent, "exit");
    const pid = await options.ready;
    parent.kill(signal);
    assert.equal((await closed)[1], signal);
    assertStopped(pid);
  });
}
