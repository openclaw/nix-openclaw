import { Worker } from "node:worker_threads";

/** Parse the bounded number of independent catalog materializers. */
export function lockJobs(value = "4") {
  if (!/^[1-8]$/.test(value)) {
    throw new Error("OPENCLAW_RUNTIME_PLUGIN_LOCK_JOBS must be an integer from 1 to 8");
  }
  return Number(value);
}

/** Materialize disjoint catalog shards without publishing partial output. */
export async function materializeRows(rows, {
  jobs = 4,
  workerData,
  workerUrl = new URL("./worker.mjs", import.meta.url),
} = {}) {
  if (!Number.isInteger(jobs) || jobs < 1 || jobs > 8) {
    throw new Error("Materialization requires 1 to 8 workers");
  }
  const workers = [];
  try {
    // Round-robin shards distribute expensive dependency probes across workers.
    const shards = Array.from({ length: Math.min(jobs, rows.length) }, () => []);
    rows.forEach((row, index) => shards[index % shards.length].push(row));
    return await Promise.all(shards.map((shard) => new Promise((resolve, reject) => {
      const worker = new Worker(workerUrl, { workerData: { ...workerData, rows: shard } });
      workers.push(worker);
      let result;
      worker.once("message", (message) => { result = message; });
      worker.once("error", reject);
      // Await clean exit, not just a message: late worker failures are fatal too.
      worker.once("exit", (code) => {
        if (code !== 0 || result === undefined) {
          reject(new Error(`Plugin lock worker exited ${code} without a complete result`));
        } else {
          resolve(result);
        }
      });
    })));
  } finally {
    // No worker may continue probing after another worker fails or we return.
    await Promise.all(workers.map((worker) => worker.terminate()));
  }
}
