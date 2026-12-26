import type { PlaygroundResult } from "@workflow/contracts";
import {
  NodeAttemptEntity,
  reusedAttempts,
  WorkflowRunEntity,
} from "@workflow/database";
import type { EntityManager } from "typeorm";
import { RunTransitionsService } from "./services/run-transitions.service";

export async function mapExecutionResult(
  manager: EntityManager,
  run: WorkflowRunEntity,
): Promise<PlaygroundResult> {
  const history = await new RunTransitionsService(
    manager.getRepository(WorkflowRunEntity),
  ).history(run.id);
  const attempts = await manager.find(NodeAttemptEntity, {
    where: { runId: run.id },
    order: { attempt: "ASC", startedAt: "ASC" },
  });
  attempts.push(...(await reusedAttempts(manager, run)));
  const latest = new Map(attempts.map((a) => [a.nodeKey, a]));
  return {
    executionId: run.id,
    status: run.status,
    ...(run.resumeAt && run.waitNode
      ? {
          wait: {
            ...(run.breakpoints?.includes(run.waitNode)
              ? {
                  breakpoint: true,
                  ...(run.debugPolicy?.failed ? { failure: true } : {}),
                }
              : {}),
            nodeKey: run.waitNode,
            resumeAt: run.resumeAt.toISOString(),
          },
        }
      : {}),
    errorMessage: run.errorMessage,
    output: run.output,
    durationMs:
      (run.finishedAt ?? new Date()).getTime() - run.queuedAt.getTime(),
    events: history.map((t) => t.toStatus),
    attempts: Array.from(
      latest.values(),
      ({ nodeKey, status, output, errorMessage }) => ({
        ...(status === "succeeded" && errorMessage ? { handled: true } : {}),
        nodeKey,
        status,
        output,
      }),
    ),
  };
}
