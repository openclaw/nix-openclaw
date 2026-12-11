import assert from "node:assert/strict";
import test from "node:test";
import { lockJobs, materializeRows } from "./runtime-plugin-locks/workers.mjs";

const workerUrl = new URL(`data:text/javascript,${encodeURIComponent(`
import { parentPort, workerData } from "node:worker_threads";
const { rows, counters } = workerData;
if (rows.includes("fail")) throw new Error("fixture failure");
if (rows.includes("exit")) process.exit(0);
if (rows.includes("hang")) {
  setInterval(() => {}, 1000);
} else {
  const counts = new Int32Array(counters);
  const active = Atomics.add(counts, 0, 1) + 1;
  Atomics.max ??= (array, index, value) => {
    let old = Atomics.load(array, index);
    while (old < value) {
      const observed = Atomics.compareExchange(array, index, old, value);
      if (observed === old) break;
      old = observed;
    }
  };
  Atomics.max(counts, 1, active);
  Atomics.wait(counts, 2, 0, 50);
  Atomics.sub(counts, 0, 1);
  parentPort.postMessage({
    results: rows.map(id => ({ lock: { id }, supported: { id } })),
    generatedFiles: rows.map(id => [id + ".package-lock.json", JSON.stringify({ id })]),
  });
}
`)}`);

function options(jobs) {
  return { jobs, workerUrl, workerData: { counters: new SharedArrayBuffer(12) } };
}
function canonical(batches) {
  return {
    results: batches.flatMap(batch => batch.results).sort((a, b) => a.lock.id - b.lock.id),
    generatedFiles: batches.flatMap(batch => batch.generatedFiles).sort(([a], [b]) => a.localeCompare(b)),
  };
}

test("parallel and serial materializers produce identical rows and sidecar bytes", async () => {
  const rows = Array.from({ length: 17 }, (_, index) => index);
  const parallel = options(4);
  assert.deepEqual(canonical(await materializeRows(rows, parallel)),
    canonical(await materializeRows(rows, options(1))));
  const counts = new Int32Array(parallel.workerData.counters);
  assert.equal(counts[0], 0);
  assert.ok(counts[1] > 1 && counts[1] <= 4);
});

test("empty and short catalogs do not create unnecessary workers", async () => {
  assert.deepEqual(await materializeRows([], options(4)), []);
  assert.equal((await materializeRows([1, 2], options(4))).length, 2);
});

for (const row of ["fail", "exit"]) {
  test(`worker ${row} aborts and terminates unfinished siblings`, { timeout: 5000 }, async () => {
    await assert.rejects(materializeRows([row, "hang"], options(2)), /fixture failure|without a complete result/);
  });
}

test("job count is explicitly bounded before starting Nix", () => {
  assert.equal(lockJobs(), 4);
  for (const value of ["1", "4", "8"]) assert.equal(lockJobs(value), Number(value));
  for (const value of ["", "0", "9", "2.5", "-1", "abc"]) {
    assert.throws(() => lockJobs(value), /must be an integer/);
  }
});
