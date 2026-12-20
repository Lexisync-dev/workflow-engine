import type { OnEdgesChange, OnNodesChange } from "@xyflow/react";
import { createStore } from "zustand/vanilla";
import { createEditorHistory } from "./editor-history";
import { type Draft, duplicateTile, type Tile, wire } from "./graph";
import type { Diagnostic } from "./RunDiagnostics";

type Sheet = "nodes" | "inspector" | null;
type ExecutionView = "results" | "history" | Diagnostic;

export type BuilderState = Draft & {
  selected: string;
  sheet: Sheet;
  view: ExecutionView;
  dirty: boolean;
  matchesCanvas: boolean;
  canUndo: boolean;
  canRedo: boolean;
  clipboard?: Tile;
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
    finishEdit: () => void;
    undo: () => void;
    redo: () => void;
    copy: () => void;
    cut: () => void;
    paste: () => boolean;
    duplicate: (id: string) => boolean;
  };
};

export function canInsert(nodes: Tile[], node?: Tile) {
  return (
    !!node &&
    nodes.length < 40 &&
    (node.data.kind !== "manual" ||
      !nodes.some((n) => n.data.kind === "manual"))
  );
}

export function createBuilderStore(
  initial: Draft,
  view: ExecutionView = "results",
) {
  const history = createEditorHistory();
  return createStore<BuilderState>()((set, get) => {
    function edit(
      patch: Partial<Draft & Pick<BuilderState, "selected" | "sheet">>,
      key?: string,
      layoutOnly = false,
    ) {
      const state = get();
      set({
        ...patch,
        ...history.record(state, { ...state, ...patch }, layoutOnly, key),
        matchesCanvas: layoutOnly && state.matchesCanvas,
      });
    }
    function move(direction: "undo" | "redo") {
      const next = history.move(get(), direction);
      if (!next) return;
      const { layoutOnly, ...draft } = next;
      set({ ...draft, matchesCanvas: layoutOnly && get().matchesCanvas });
    }
    function insert(node?: Tile) {
      const { nodes, actions } = get();
      if (!node || !canInsert(nodes, node)) return false;
      actions.addNode(duplicateTile(node, nodes, crypto.randomUUID()));
      return true;
    }
    function copy() {
      const { nodes, selected } = get();
      const node = nodes.find((n) => n.id === selected);
      if (node)
        set({
          clipboard: structuredClone({
            id: node.id,
            type: node.type,
            position: node.position,
            data: node.data,
          }),
        });
    }
    return {
      ...initial,
      selected:
        initial.nodes.find((n) => n.data.kind === "condition")?.id ??
        initial.nodes[0]?.id ??
        "",
      sheet: null,
      view,
      dirty: false,
      matchesCanvas: true,
      canUndo: false,
      canRedo: false,
      actions: {
        finishEdit: history.finish,
        undo: () => move("undo"),
        redo: () => move("redo"),
        copy,
        cut: () => {
          if (get().selected) {
            copy();
            get().actions.removeSelected();
          }
        },
        paste: () => insert(get().clipboard),
        duplicate: (id) => insert(get().nodes.find((n) => n.id === id)),
        select: (selected) => {
          history.finish();
          set({ selected });
        },
        setSheet: (sheet) => set({ sheet }),
        setView: (view) => set({ view }),
        rename: (name) => {
          if (name !== get().name) edit({ name }, "name");
        },
        markSaved: (name) => {
          history.save();
          set({ name, dirty: false });
        },
        showExecution: () => {
          history.finish();
          set({ matchesCanvas: true });
        },
        addNode: (node) => {
          const { nodes } = get();
          if (canInsert(nodes, node))
            edit({ nodes: [...nodes, node], selected: node.id });
        },
        updateSelected: (data) => {
          const { nodes, selected } = get();
          const node = nodes.find((n) => n.id === selected);
          if (!node) return;
          const field =
            node.data.label !== data.label
              ? "label"
              : Object.keys(data.config).find(
                  (k) => data.config[k] !== node.data.config[k],
                );
          if (field === undefined) return;
          edit(
            {
              nodes: nodes.map((n) => (n.id === selected ? { ...n, data } : n)),
            },
            `field:${selected}:${field}`,
          );
        },
        removeSelected: () => {
          const { nodes, edges, selected } = get();
          if (!selected) {
            if (edges.some((e) => e.selected))
              edit({ edges: edges.filter((e) => !e.selected) });
            return;
          }
          edit({
            nodes: nodes.filter((n) => n.id !== selected),
            edges: edges.filter(
              (e) => e.source !== selected && e.target !== selected,
            ),
            selected: "",
            sheet: null,
          });
        },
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
          edit({ edges: [...edges, wire(source, target, port)] });
          return true;
        },
        onNodesChange: (changes) => {
          const state = get();
          const nodes = changes.applyTo(state.nodes);
          if (changes.getByType("remove").length) {
            const ids = new Set(nodes.map((n) => n.id));
            edit({
              nodes,
              edges: state.edges.filter(
                (e) => ids.has(e.source) && ids.has(e.target),
              ),
              selected: ids.has(state.selected) ? state.selected : "",
            });
            return;
          }
          const positions = changes.getByType("position");
          if (
            positions.length &&
            nodes.some(
              ({ position: p }, i) =>
                p.x !== state.nodes[i].position.x ||
                p.y !== state.nodes[i].position.y,
            )
          ) {
            edit(
              { nodes },
              positions[0].dragging === undefined
                ? undefined
                : `drag:${positions[0].id}`,
              true,
            );
          } else set({ nodes });
          if (positions.some((p) => p.dragging === false)) history.finish();
        },
        onEdgesChange: (changes) => {
          const edges = changes.applyTo(get().edges);
          if (changes.getByType("remove").length) edit({ edges });
          else set({ edges });
        },
      },
    };
  });
}
