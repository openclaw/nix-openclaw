import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";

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
  const stopWorkers = () => {
    for (const worker of workers) {
      if (worker.child.pid && (!worker.exited || worker.failed)) {
        try {
          process.kill(-worker.child.pid, "SIGKILL");
        } catch (error) {
          if (error.code !== "ESRCH") throw error;
        }
      }
    }
  };
  const signals = ["SIGINT", "SIGTERM"];
  const handlers = signals.map((signal) => () => {
    stopWorkers();
    signals.forEach((name, index) => process.off(name, handlers[index]));
    process.kill(process.pid, signal);
  });
  signals.forEach((signal, index) => process.once(signal, handlers[index]));
  try {
    // Round-robin shards distribute expensive dependency probes across workers.
    const shards = Array.from({ length: Math.min(jobs, rows.length) }, () => []);
    rows.forEach((row, index) => shards[index % shards.length].push(row));
    return await Promise.all(shards.map((shard) => new Promise((resolve, reject) => {
      // Linux/Darwin workers lead separate process groups so a failed sibling
      // can cancel synchronous Nix/prefetch subprocesses as well as their owner.
      const child = fork(fileURLToPath(workerUrl), [], {
        detached: true,
        stdio: ["ignore", "inherit", "inherit", "ipc"],
      });
      const worker = { child, exited: false, failed: false };
      workers.push(worker);
      let result;
      worker.closed = new Promise((done) => child.once("close", done));
      child.once("message", (message) => { result = message; });
      child.once("error", reject);
      // Await clean exit, not just a message: late worker failures are fatal too.
      child.once("exit", (code, signal) => {
        worker.exited = true;
        if (code !== 0 || result === undefined) {
          worker.failed = true;
          reject(new Error(`Plugin lock worker exited ${code ?? signal} without a complete result`));
        } else {
          resolve(result);
        }
      });
      child.send({ ...workerData, rows: shard });
    })));
  } finally {
    signals.forEach((signal, index) => process.off(signal, handlers[index]));
    stopWorkers();
    await Promise.all(workers.map((worker) => worker.closed));
  }
}
