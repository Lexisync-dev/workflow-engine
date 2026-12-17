import { Inject, Injectable, type OnModuleDestroy } from "@nestjs/common";
import type { Json, WorkflowRuntime } from "@workflow/engine";
import { ExecutionEngineService } from "../workflows/execution-engine.service";
import { jobName, runJob } from "./run-job";

async function connect() {
  const { createProducer } = await import("./producer");
  return createProducer();
}

@Injectable()
export class RunQueueService implements OnModuleDestroy {
  private producer?: ReturnType<typeof connect>;

  constructor(
    @Inject(ExecutionEngineService)
    private readonly engine: Pick<WorkflowRuntime, "enqueue">,
  ) {}

  async enqueue(versionId: string, input: Json = null) {
    const run = await this.engine.enqueue(versionId, input);
    try {
      await this.dispatch(run.id);
    } catch {
      throw new DispatchError(run.id);
    }
    return run;
  }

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

  async onModuleDestroy() {
    const queue = await this.producer;
    await queue?.close();
  }
}

export class DispatchError extends Error {
  constructor(readonly runId: string) {
    super(`Queue delivery unconfirmed. Retry dispatch for run ${runId}.`);
  }
}
