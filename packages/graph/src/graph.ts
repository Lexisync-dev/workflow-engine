/** A directed dependency from an upstream output to a downstream input. */
export interface GraphEdge {
  readonly source: string;
  readonly target: string;
  readonly sourcePort?: string;
  readonly targetPort?: string;
}

export type GraphErrorCode =
  | "INVALID_NODE"
  | "DUPLICATE_NODE"
  | "UNKNOWN_NODE"
  | "DUPLICATE_EDGE"
  | "CYCLE";

export class GraphError extends Error {
  constructor(
    readonly code: GraphErrorCode,
    readonly nodeIds: readonly string[],
  ) {
    super(`${code}: ${nodeIds.join(" -> ")}`);
    this.name = "GraphError";
  }
}

type Neighbors = { parents: Set<string>; children: Set<string> };

/** A snapshot of a graph. Structural errors fail immediately. Cycles can be
 * inspected and traversed, but cannot be scheduled. */
export class DirectedGraph {
  private readonly index = new Map<string, Neighbors>();
  private readonly edgeCount: number;
  private layers?: string[][];

  constructor(ids: readonly string[], edges: readonly GraphEdge[]) {
    for (const id of ids) {
      if (!id.trim()) throw new GraphError("INVALID_NODE", [id]);
      if (this.index.has(id)) throw new GraphError("DUPLICATE_NODE", [id]);
      this.index.set(id, { parents: new Set(), children: new Set() });
    }
    const seen = new Set<string>();
    for (const {
      source,
      target,
      sourcePort = "out",
      targetPort = "in",
    } of edges) {
      const from = this.lookup(source);
      const to = this.lookup(target);
      const key = JSON.stringify([source, sourcePort, target, targetPort]);
      if (seen.has(key))
        throw new GraphError("DUPLICATE_EDGE", [source, target]);
      seen.add(key);
      // Two wires between distinct ports still require only one parent to finish.
      from.children.add(target);
      to.parents.add(source);
    }
    this.edgeCount = edges.length;
  }

  private lookup(id: string) {
    const neighbors = this.index.get(id);
    if (!neighbors) throw new GraphError("UNKNOWN_NODE", [id]);
    return neighbors;
  }

  roots() {
    return [...this.index.keys()].filter((id) => !this.lookup(id).parents.size);
  }

  leaves() {
    return [...this.index.keys()].filter(
      (id) => !this.lookup(id).children.size,
    );
  }

  predecessors(id: string) {
    return [...this.lookup(id).parents];
  }
  successors(id: string) {
    return [...this.lookup(id).children];
  }

  private walk(
    start: string,
    direction: "parents" | "children",
    depthFirst: boolean,
  ) {
    this.lookup(start);
    const seen = new Set<string>();
    const pending = [start];
    let cursor = 0;
    while (cursor < pending.length) {
      const id = depthFirst ? (pending.pop() as string) : pending[cursor++];
      if (seen.has(id)) continue;
      seen.add(id);
      const neighbors = this.lookup(id)[direction];
      for (const next of depthFirst ? [...neighbors].reverse() : neighbors) {
        if (!seen.has(next)) pending.push(next);
      }
    }
    return [...seen];
  }

  bfs(start: string) {
    return this.walk(start, "children", false);
  }
  dfs(start: string) {
    return this.walk(start, "children", true);
  }
  ancestors(id: string) {
    return this.walk(id, "parents", false).slice(1);
  }
  descendants(id: string) {
    return this.bfs(id).slice(1);
  }

  hasPath(source: string, target: string) {
    this.lookup(target);
    return this.bfs(source).includes(target);
  }

  wouldCreateCycle(source: string, target: string) {
    return this.hasPath(target, source);
  }

  /** Kahn's algorithm. Each layer is one wave of independent tasks. */
  private plan() {
    if (this.layers) return this.layers;
    const remaining = new Map<string, number>();
    for (const [id, { parents }] of this.index) remaining.set(id, parents.size);
    const layers: string[][] = [];
    let wave = this.roots();
    while (wave.length) {
      layers.push(wave);
      const next: string[] = [];
      for (const id of wave) {
        remaining.delete(id);
        for (const child of this.lookup(id).children) {
          const count = (remaining.get(child) as number) - 1;
          remaining.set(child, count);
          if (count === 0) next.push(child);
        }
      }
      wave = next;
    }
    if (remaining.size) {
      // Every remaining vertex has a remaining parent. Follow parents until
      // one repeats, then reverse to report the actual directed cycle.
      const path: string[] = [];
      const positions = new Map<string, number>();
      let id = remaining.keys().next().value as string;
      while (!positions.has(id)) {
        positions.set(id, path.length);
        path.push(id);
        id = this.predecessors(id).find((parent) =>
          remaining.has(parent),
        ) as string;
      }
      const cycle = path.slice(positions.get(id));
      cycle.push(id);
      throw new GraphError("CYCLE", cycle.reverse());
    }
    this.layers = layers;
    return layers;
  }

  findCycle(): string[] | null {
    try {
      this.plan();
      return null;
    } catch (error) {
      if (error instanceof GraphError && error.code === "CYCLE")
        return [...error.nodeIds];
      throw error;
    }
  }

  executionLayers() {
    return this.plan().map((layer) => [...layer]);
  }
  topologicalSort() {
    return this.plan().flat();
  }

  /** AND dependencies. Exclude active, failed or otherwise unavailable nodes.
   * Only successful completions release downstream work. */
  readyNodes(
    completed: ReadonlySet<string>,
    unavailable: ReadonlySet<string> = new Set(),
  ) {
    for (const id of completed) this.lookup(id);
    for (const id of unavailable) this.lookup(id);
    return this.topologicalSort().filter(
      (id) =>
        !completed.has(id) &&
        !unavailable.has(id) &&
        this.predecessors(id).every((parent) => completed.has(parent)),
    );
  }

  /** A chain has exactly one root, no forks or joins and no extra components. */
  linearOrder(): string[] | null {
    if (!this.index.size) return [];
    if (this.edgeCount !== this.index.size - 1) return null;
    for (const { parents, children } of this.index.values()) {
      if (parents.size > 1 || children.size > 1) return null;
    }
    if (this.findCycle()) return null;
    return this.topologicalSort();
  }
}
