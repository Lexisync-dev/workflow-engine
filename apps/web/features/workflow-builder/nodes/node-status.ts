import type { PlaygroundResult } from "@workflow/contracts";
import { isActiveStatus } from "../../../lib/executions/run-state";
import type { Draft } from "../model/graph";

export type NodeStatus =
  | PlaygroundResult["attempts"][number]["status"]
  | "handled"
  | "waiting"
  | "pending"
  | "skipped";

export function nodeStatuses(
  nodes: Draft["nodes"],
  edges: Draft["edges"],
  result?: PlaygroundResult,
) {
  const states = new Map<string, NodeStatus>();
  if (!result) return states;
  const active = isActiveStatus(result.status);
  const attempts = new Map(result.attempts.map((a) => [a.nodeKey, a]));
  for (const { id } of nodes) {
    const attempt = attempts.get(id);
    states.set(
      id,
      result.wait?.nodeKey === id
        ? "waiting"
        : attempt?.handled
          ? "handled"
          : (attempt?.status ?? (active ? "pending" : "skipped")),
    );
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

// A merge may have succeeded via a different input. Inspect the actual emitted
// port before highlighting its incoming route, including falsy port values.
export function edgeStatuses(
  edges: Draft["edges"],
  states: ReadonlyMap<string, NodeStatus>,
  result?: PlaygroundResult,
) {
  const routes = new Map<string, NodeStatus>();
  if (!result) return routes;
  const attempts = new Map(result.attempts.map((a) => [a.nodeKey, a]));
  for (const { id, source, sourceHandle, target } of edges) {
    const from = attempts.get(source);
    const to = states.get(target);
    if (states.get(source) === "skipped" || to === "skipped") {
      routes.set(id, "skipped");
    } else if (from?.status === "succeeded" && from.output !== null && to) {
      if (!Object.hasOwn(from.output, sourceHandle ?? "out"))
        routes.set(id, "skipped");
      else if (to !== "pending" || result.status === "running")
        routes.set(id, to);
    }
  }
  return routes;
}
