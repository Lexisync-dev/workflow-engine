import type { PlaygroundResult } from "@workflow/contracts";
import type { Draft } from "./graph";

export type NodeStatus =
  PlaygroundResult["attempts"][number]["status"] | "pending" | "skipped";

export function nodeStatuses(
  nodes: Draft["nodes"],
  edges: Draft["edges"],
  result?: PlaygroundResult,
) {
  const states = new Map<string, NodeStatus>();
  if (!result) return states;
  const active = result.status === "running" || result.status === "queued";
  const attempts = new Map(result.attempts.map((a) => [a.nodeKey, a]));
  for (const { id } of nodes) {
    const attempt = attempts.get(id);
    states.set(id, attempt?.status ?? (active ? "pending" : "skipped"));
  }
  if (!active) return states;

  // Match the scheduler's port-presence rule. A merge must wait while any
  // predecessor could still provide input. Canvas order need not be topological.
  const incoming = new Map<string, Draft["edges"]>();
  for (const edge of edges) {
    const group = incoming.get(edge.target) ?? [];
    group.push(edge);
    incoming.set(edge.target, group);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const [id, links] of incoming) {
      if (states.get(id) !== "pending") continue;
      const inactive = links.every(({ source, sourceHandle }) => {
        if (states.get(source) === "skipped") return true;
        const parent = attempts.get(source);
        return (
          parent?.status === "succeeded" &&
          parent.output !== null &&
          !Object.hasOwn(parent.output, sourceHandle ?? "out")
        );
      });
      if (inactive) {
        states.set(id, "skipped");
        changed = true;
      }
    }
  }
  return states;
}
