import { observe, traceparent } from "@workflow/observability";
import { jobName, runJob } from "./job";

async function connect(name?: string) {
  const { createProducer } = await import("./producer");
  return createProducer(name);
}

export class RunPublisher {
  constructor(private readonly name?: string) {}
  private producer?: ReturnType<typeof connect>;
  async dispatch(runId: string) {
    const { data, options } = runJob(runId);
    await observe("queue.publish", { runId: data.runId }, async () => {
      const metadata = traceparent();
      await this.withProducer((queue) =>
        queue.add(jobName, data, {
          ...options,
          ...(metadata ? { telemetry: { metadata } } : {}),
        }),
      );
    });
  }

  async removeWaiting(runId: string) {
    const { options } = runJob(runId);
    await this.withProducer((queue) => queue.remove(options.jobId));
  }

  private async withProducer(
    operation: (queue: Awaited<ReturnType<typeof connect>>) => Promise<unknown>,
  ) {
    this.producer ??= connect(this.name);
    const pending = this.producer;
    try {
      const queue = await pending;
      await operation(queue);
    } catch (error) {
      // Concurrent publishers share the connection. Retire only the failed
      // instance so a later dispatch can establish a fresh connection.
      if (this.producer === pending) {
        this.producer = undefined;
        await pending.then((queue) => queue.close()).catch(() => {});
      }
      throw error;
    }
  }

  async close() {
    const queue = await this.producer;
    await queue?.close();
  }
}
