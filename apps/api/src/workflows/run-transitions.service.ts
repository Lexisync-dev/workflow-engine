import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import type { RunEvent } from "@workflow/fsm";
import type { EntityManager, Repository } from "typeorm";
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
      const run = await lockRun(manager, runId);
      return recordTransition(manager, run, event, metadata, at);
    });
  }

  history(runId: string) {
    return this.runs.manager.find(WorkflowRunTransitionEntity, {
      where: { runId },
      order: { sequence: "ASC" },
    });
  }
}

// Keep the lock, related attempt writes and history in the caller's transaction.
export async function lockRun(manager: EntityManager, runId: string) {
  const run = await manager.findOne(WorkflowRunEntity, {
    where: { id: runId },
    lock: { mode: "pessimistic_write" },
  });
  if (!run) throw new NotFoundException("Workflow run not found");
  return run;
}

export async function recordTransition(
  manager: EntityManager,
  run: WorkflowRunEntity,
  event: RunEvent,
  metadata: Record<string, unknown> = {},
  createdAt = new Date(),
) {
  const fromStatus = run.status;
  run.applyEvent(event, createdAt);
  await manager.save(run);
  await manager.save(WorkflowRunTransitionEntity, {
    runId: run.id,
    fromStatus,
    toStatus: run.status,
    event,
    metadata,
    createdAt,
  });
  return run;
}
