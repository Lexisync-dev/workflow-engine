import { InvalidPlan } from "../errors/invalid-plan";
import type { Outputs } from "../interfaces/node-context";
export function restoreCheckpoints<
  T extends {
    nodeKey: string;
    complete(output: Outputs): Record<string, Outputs> | undefined;
  },
>(
  schedule: { next: () => T | undefined },
  completed: ReadonlyMap<string, Outputs>,
  resumeAt?: string,
) {
  if (!completed.size && !resumeAt) return schedule;

  // Rebuild port routing from committed results before invoking any handlers.
  // A ready sibling can still be unfinished when another branch is cached.
  const waiting: T[] = [];
  let restored = 0;
  while (restored < completed.size) {
    const step = schedule.next();
    if (!step) throw new InvalidPlan("Unreachable saved node output.");
    const output = completed.get(step.nodeKey);
    if (!output) {
      waiting.push(step);
      continue;
    }
    if (step.complete(output))
      throw new InvalidPlan("Running workflow has no unfinished nodes.");
    restored++;
  }
  // A failed branch may have unfinished siblings ahead of it in the ready queue.
  if (resumeAt) {
    let position = waiting.findIndex((s) => s.nodeKey === resumeAt);
    while (position < 0) {
      const step = schedule.next();
      if (!step) throw new InvalidPlan("Retry node is not ready.");
      waiting.push(step);
      if (step.nodeKey === resumeAt) position = waiting.length - 1;
    }
    waiting.unshift(...waiting.splice(position, 1));
  }
  let index = 0;
  return { next: () => waiting[index++] ?? schedule.next() };
}
