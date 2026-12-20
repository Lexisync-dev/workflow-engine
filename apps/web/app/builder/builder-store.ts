import type { OnEdgesChange, OnNodesChange } from "@xyflow/react";
import { createStore } from "zustand/vanilla";
import { type Draft, type Tile, wire } from "./graph";
import type { Diagnostic } from "./RunDiagnostics";

type Sheet = "nodes" | "inspector" | null;
type ExecutionView = "results" | "history" | Diagnostic;

export type BuilderState = Draft & {
  selected: string;
  sheet: Sheet;
  view: ExecutionView;
  dirty: boolean;
  matchesCanvas: boolean;
  actions: {
    select: (id: string) => void;
    setSheet: (sheet: Sheet) => void;
    setView: (view: ExecutionView) => void;
    rename: (name: string) => void;
    markSaved: (name: string) => void;
    showExecution: () => void;
    addNode: (node: Tile) => void;
    updateSelected: (data: Tile["data"]) => void;
    removeSelected: () => void;
    connect: (source: string, target: string, port: string) => boolean;
    onNodesChange: OnNodesChange<Tile>;
    onEdgesChange: OnEdgesChange;
  };
};

const edited = { dirty: true, matchesCanvas: false };

export function createBuilderStore(
  { name, nodes, edges }: Draft,
  view: ExecutionView = "results",
) {
  return createStore<BuilderState>()((set, get) => ({
    name,
    nodes,
    edges,
    selected:
      nodes.find((n) => n.data.kind === "condition")?.id ?? nodes[0]?.id ?? "",
    sheet: null,
    view,
    dirty: false,
    matchesCanvas: true,
    actions: {
      select: (selected) => set({ selected }),
      setSheet: (sheet) => set({ sheet }),
      setView: (view) => set({ view }),
      rename: (name) => set({ name, ...edited }),
      markSaved: (name) => set({ name, dirty: false }),
      showExecution: () => set({ matchesCanvas: true }),
      addNode: (node) =>
        set((state) => ({
          nodes: [...state.nodes, node],
          selected: node.id,
          ...edited,
        })),
      updateSelected: (data) =>
        set(({ nodes, selected }) => ({
          nodes: nodes.map((n) => (n.id === selected ? { ...n, data } : n)),
          ...edited,
        })),
      removeSelected: () =>
        set(({ nodes, edges, selected }) => ({
          nodes: nodes.filter((n) => n.id !== selected),
          edges: edges.filter(
            (e) => e.source !== selected && e.target !== selected,
          ),
          selected: "",
          sheet: null,
          ...edited,
        })),
      connect: (source, target, port) => {
        const { edges } = get();
        if (
          source === target ||
          edges.some(
            (e) =>
              e.source === source &&
              e.target === target &&
              (e.sourceHandle ?? "out") === port,
          )
        )
          return false;
        set({ edges: [...edges, wire(source, target, port)], ...edited });
        return true;
      },
      onNodesChange: (changes) =>
        set((state) => {
          const nodes = changes.applyTo(state.nodes);
          if (changes.getByType("remove").length) {
            const ids = new Set(nodes.map((n) => n.id));
            return {
              nodes,
              edges: state.edges.filter(
                (e) => ids.has(e.source) && ids.has(e.target),
              ),
              selected: ids.has(state.selected) ? state.selected : "",
              ...edited,
            };
          }
          // Position changes affect the saved layout but preserve execution badges.
          return {
            nodes,
            dirty: state.dirty || changes.getByType("position").length > 0,
          };
        }),
      onEdgesChange: (changes) =>
        set((state) => ({
          edges: changes.applyTo(state.edges),
          ...(changes.getByType("remove").length ? edited : {}),
        })),
    },
  }));
}
