import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { lockJobs, materializeRows } from "./runtime-plugin-locks/workers.mjs";

function fixture(t, jobs = 4) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "lock-workers-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, "worker.mjs");
  fs.writeFileSync(file, `
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { run } from ${JSON.stringify(new URL("./runtime-plugin-locks/io.mjs", import.meta.url).href)};
const [{ rows, directory, barrierSize }] = await once(process, "message");
async function waitFor(name) {
  const watcher = fs.watch(directory);
  try {
    while (!fs.existsSync(path.join(directory, name))) await once(watcher, "change");
  } finally { watcher.close(); }
}
if (rows.includes("fail") || rows.includes("exit")) {
  await waitFor("probe-pid");
  process.exit(rows.includes("fail") ? 1 : 0);
}
if (rows.includes("block") || rows.includes("orphan")) {
  run(process.execPath, ["-e", \`
    require("node:fs").writeFileSync(process.argv[1], String(process.pid));
    if (process.argv[2] === "orphan") process.kill(process.ppid, "SIGKILL");
    setInterval(() => {}, 1000);
  \`, path.join(directory, "probe-pid"), rows.includes("orphan") ? "orphan" : "block"]);
} else {
  fs.writeFileSync(path.join(directory, "active-" + process.pid), "");
  // A barrier proves actual overlap without timing-based concurrency assertions.
  fs.writeFileSync(path.join(directory, "started-" + rows[0]), "");
  await Promise.all(Array.from({ length: barrierSize }, (_, id) => waitFor("started-" + id)));
  process.send({
    results: rows.map(id => ({ lock: { id }, supported: { id } })),
    generatedFiles: rows.map(id => [id + ".package-lock.json", JSON.stringify({ id })]),
  }, () => process.disconnect());
}
`);
  return { jobs, workerUrl: pathToFileURL(file), workerData: { directory, barrierSize: jobs } };
}

function canonical(batches) {
  return {
    results: batches.flatMap(batch => batch.results).sort((a, b) => a.lock.id - b.lock.id),
    generatedFiles: batches.flatMap(batch => batch.generatedFiles).sort(([a], [b]) => a.localeCompare(b)),
  };
}

test("parallel and serial materializers produce identical rows and sidecar bytes", { timeout: 5000 }, async (t) => {
  const rows = Array.from({ length: 17 }, (_, index) => index);
  const parallel = fixture(t);
  assert.deepEqual(canonical(await materializeRows(rows, parallel)),
    canonical(await materializeRows(rows, fixture(t, 1))));
  assert.equal(fs.readdirSync(parallel.workerData.directory).filter(name => name.startsWith("active-")).length, 4);
});

test("empty and short catalogs create at most one worker per row", async (t) => {
  assert.deepEqual(await materializeRows([], fixture(t)), []);
  const options = fixture(t);
  options.workerData.barrierSize = 2;
  assert.equal((await materializeRows([0, 1], options)).length, 2);
});

for (const row of ["fail", "exit"]) {
  test(`worker ${row} cancels a real synchronous subprocess in its sibling`, { timeout: 5000 }, async (t) => {
    const options = fixture(t, 2);
    await assert.rejects(materializeRows([row, "block"], options), /without a complete result/);
    const pid = Number(fs.readFileSync(path.join(options.workerData.directory, "probe-pid"), "utf8"));
    const state = (() => {
      try { return execFileSync("ps", ["-p", String(pid), "-o", "stat="], { encoding: "utf8" }).trim(); }
      catch (error) { if (error.status === 1) return ""; throw error; }
    })();
    assert.ok(state === "" || state.startsWith("Z"), `probe ${pid} still running: ${state}`);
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
  const options = fixture(t, 1);
  await assert.rejects(materializeRows(["orphan"], options), /exited SIGKILL/);
  const pid = Number(fs.readFileSync(path.join(options.workerData.directory, "probe-pid"), "utf8"));
  let state = "";
  try { state = execFileSync("ps", ["-p", String(pid), "-o", "stat="], { encoding: "utf8" }).trim(); }
  catch (error) { if (error.status !== 1) throw error; }
  assert.ok(state === "" || state.startsWith("Z"), `orphan probe ${pid} still running: ${state}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  test(`parent ${signal} cancels detached worker probes`, { timeout: 5000 }, async (t) => {
    const options = fixture(t, 1);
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
    const marker = path.join(options.workerData.directory, "probe-pid");
    const watcher = fs.watch(options.workerData.directory);
    try { while (!fs.existsSync(marker)) await once(watcher, "change"); }
    finally { watcher.close(); }
    const pid = Number(fs.readFileSync(marker, "utf8"));
    parent.kill(signal);
    assert.equal((await closed)[1], signal);
    let state = "";
    try { state = execFileSync("ps", ["-p", String(pid), "-o", "stat="], { encoding: "utf8" }).trim(); }
    catch (error) { if (error.status !== 1) throw error; }
    assert.ok(state === "" || state.startsWith("Z"), `cancelled probe ${pid} still running: ${state}`);
  });
}
