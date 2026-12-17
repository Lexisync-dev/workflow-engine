import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { WorkflowRuntime } from "@workflow/engine";
import type { RunEvent } from "@workflow/fsm";
import type { Repository } from "typeorm";
import { WorkflowRunEntity } from "./run.entity";
import { WorkflowRunTransitionEntity } from "./run-transition.entity";
import { TypeOrmExecutionStore } from "./typeorm-execution-store";

@Injectable()
export class RunTransitionsService {
  constructor(
    @InjectRepository(WorkflowRunEntity)
    private readonly runs: Repository<WorkflowRunEntity>,
  ) {}

  transition(
    runId: string,
    event: RunEvent,
    metadata: Record<string, unknown> = {},
    at?: Date,
  ) {
    return new WorkflowRuntime(new TypeOrmExecutionStore(this.runs)).transition(
      runId,
      event,
      metadata,
      at,
    );
  }

  history(runId: string) {
    return this.runs.manager.find(WorkflowRunTransitionEntity, {
      where: { runId },
      order: { sequence: "ASC" },
    });
  }
}
