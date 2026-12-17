import type { Worker } from "bullmq";
export async function runUntilShutdown(
  worker: Worker,
  stopScanner: () => Promise<void> | undefined,
) {
  let scan: Promise<void> | undefined;
  let closing: Promise<void> | undefined;
  const shutdown = () => {
    scan = stopScanner();
    closing ??= worker.close();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
  try {
    await worker.run();
  } finally {
    shutdown();
    await Promise.all([closing, scan]);
    process.off("SIGTERM", shutdown);
    process.off("SIGINT", shutdown);
  }
}
