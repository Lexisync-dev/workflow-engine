# @workflow/graph

A dependency-free TypeScript workspace for directed workflow graphs. Both the NestJS API and React Flow editor use it. To use it from another workspace, add `"@workflow/graph": "workspace:*"` to that workspace's dependencies and run `bun install` at the repository root.

## Plan a workflow

A source must succeed before its target can start. For example, a summary and a tag list can be generated independently after reading a document. Publishing needs both results.

```ts
import { DirectedGraph } from "@workflow/graph";

const graph = new DirectedGraph(
  ["read", "summarize", "tag", "publish"],
  [
    { source: "read", target: "summarize" },
    { source: "read", target: "tag" },
    { source: "summarize", target: "publish" },
    { source: "tag", target: "publish" },
  ],
);

graph.executionLayers(); // [["read"], ["summarize", "tag"], ["publish"]]
graph.readyNodes(new Set(["read"]), new Set(["tag"])); // ["summarize"]
graph.readyNodes(new Set(["read", "summarize", "tag"])); // ["publish"]
graph.wouldCreateCycle("publish", "read"); // true
```

`readyNodes(completed, unavailable)` returns a snapshot. Pass successful node IDs in the first set and running, failed, or otherwise blocked IDs in the second. Recompute after each state change. Independent branches can advance without waiting for an entire layer to finish. Workers must still claim tasks atomically. The package does not run prompts, schedule retries or persist state.

## API

| Method                                   | Result                                                                          |
| ---------------------------------------- | ------------------------------------------------------------------------------- |
| `roots()`, `leaves()`                    | Nodes without incoming or outgoing dependencies. Isolated nodes appear in both. |
| `predecessors(id)`, `successors(id)`     | Direct dependencies or dependents.                                              |
| `ancestors(id)`, `descendants(id)`       | All upstream or downstream IDs, excluding the start.                            |
| `bfs(id)`, `dfs(id)`                     | Iterative breadth-first or depth-first traversal, including the start.          |
| `hasPath(from, to)`                      | Reachability, including a zero-length path to the same node.                    |
| `wouldCreateCycle(from, to)`             | Whether adding this edge would close a cycle.                                   |
| `findCycle()`                            | One closed cycle path, or `null`.                                               |
| `topologicalSort()`, `executionLayers()` | Dependency order or parallel groups using Kahn's algorithm.                     |
| `linearOrder()`                          | IDs in chain order, `[]` for an empty graph or `null` for a non-chain.          |

Construction rejects blank or duplicate node IDs, missing endpoints and duplicate edges. Edges support optional `sourcePort` and `targetPort` fields, defaulting to `out` and `in`. Distinct port connections between the same nodes count as one scheduling dependency.

Cyclic graphs remain traversable. Scheduling them throws `GraphError` with code `CYCLE` and a closed path in `nodeIds`. Input order breaks ties. Construction, traversal and planning take O(V + E) time and space. Build a fresh graph after changing the wiring.

## Linear editor helpers

- `chainEdges(ids)` connects consecutive IDs.
- `orderChain(nodes, edges)` preserves node payloads and returns `null` for malformed, disconnected, cyclic or branching input.
- `canLinkChain(edges, source, target)` checks a proposed link for occupied handles and cycles during editing. Use `orderChain` to validate the complete graph before saving.

The existing prompt API saves one chain. The planning APIs also support forks, joins and disconnected components.

Run `bun run test --filter=@workflow/graph` from the repository root. These tests require no database.
