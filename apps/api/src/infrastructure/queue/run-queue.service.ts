import { Inject, Injectable, type OnModuleDestroy } from "@nestjs/common";
import type { Json, WorkflowRuntime } from "@workflow/engine";
import { RunPublisher } from "@workflow/queue";
import { ExecutionEngineService } from "../../modules/executions/services/execution-engine.service";
import { InProcessRunnerService } from "./in-process-runner.service";
@Injectable()
export class RunQueueService implements OnModuleDestroy {
  private readonly publisher = new RunPublisher();

  constructor(
    @Inject(ExecutionEngineService)
    private readonly engine: Pick<WorkflowRuntime, "enqueue">,
    @Inject(InProcessRunnerService)
    private readonly local?: InProcessRunnerService,
  ) {}

  async enqueue(
    versionId: string,
    input: Json = null,
    breakpoints?: string[],
    debugPolicy?: { field?: string; equals?: string; onFailure?: boolean },
  ) {
    const run = await this.engine.enqueue(
      versionId,
      input,
      breakpoints,
      debugPolicy,
    );
    try {
      await this.dispatch(run.id);
    } catch {
      throw new DispatchError(run.id);
    }
    return run;
  }

  dispatch(id: string) {
    if (this.local?.enabled) return Promise.resolve(this.local.wake());
    return this.publisher.dispatch(id);
  }
  removeWaiting(id: string) {
    if (this.local?.enabled) return Promise.resolve();
    return this.publisher.removeWaiting(id);
  }
  onModuleDestroy() {
    return this.publisher.close();
  }
}
export class DispatchError extends Error {
  constructor(readonly runId: string) {
    super(`Queue delivery unconfirmed. Retry dispatch for run ${runId}.`);
  }
}
