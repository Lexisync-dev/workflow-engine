import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import type { RunEvent } from "@workflow/fsm";
import type { Repository } from "typeorm";
import { WorkflowRunEntity } from "./run.entity";
import { WorkflowRunTransitionEntity } from "./run-transition.entity";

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
    return this.runs.manager.transaction(async (manager) => {
      const run = await manager.findOne(WorkflowRunEntity, {
        where: { id: runId },
        lock: { mode: "pessimistic_write" },
      });
      if (!run) throw new NotFoundException("Workflow run not found");
      const fromStatus = run.status;
      const createdAt = at ?? new Date();
      run.applyEvent(event, createdAt);
      await manager.save(run);
      await manager.save(WorkflowRunTransitionEntity, {
        runId,
        fromStatus,
        toStatus: run.status,
        event,
        metadata,
        createdAt,
      });
      return run;
    });
  }

  history(runId: string) {
    return this.runs.manager.find(WorkflowRunTransitionEntity, {
      where: { runId },
      order: { sequence: "ASC" },
    });
  }
}
