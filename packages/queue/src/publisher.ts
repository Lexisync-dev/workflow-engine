import { jobName, runJob } from "./job";

async function connect() {
  const { createProducer } = await import("./producer");
  return createProducer();
}

export class RunPublisher {
  private producer?: ReturnType<typeof connect>;
  async dispatch(runId: string) {
    const { data, options } = runJob(runId);
    await this.withProducer((queue) => queue.add(jobName, data, options));
  }

  async removeWaiting(runId: string) {
    const { options } = runJob(runId);
    await this.withProducer((queue) => queue.remove(options.jobId));
  }

  private async withProducer(
    operation: (queue: Awaited<ReturnType<typeof connect>>) => Promise<unknown>,
  ) {
    this.producer ??= connect();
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
