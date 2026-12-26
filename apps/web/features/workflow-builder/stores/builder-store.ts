import {
  type CanvasAnnotation,
  connectionIssue,
  type PlaygroundKind,
  pruneGroups,
} from "@workflow/contracts";
import { ports } from "@workflow/node-definitions";
import type { OnEdgesChange, OnNodesChange } from "@xyflow/react";
import { createStore } from "zustand/vanilla";
import {
  type Arrangement,
  arrangeSelection,
  type Guide,
  snapDrag,
} from "../canvas/alignment";
import { canGroup, noteSize } from "../canvas/annotations";
import { layoutWorkflow } from "../canvas/auto-layout";
import { splitEdge } from "../canvas/edge-insertion";
import type { Diagnostic } from "../execution-panel/RunDiagnostics";
import type { PreviewState } from "../expressions/expression-preview";
import {
  cleanDraft,
  type Draft,
  duplicateGroup,
  insertionIssue,
  type NodeGroup,
  selectedGroup,
  serialize,
  type Tile,
  wire,
} from "../model/graph";
import { createEditorHistory } from "./editor-history";

type Sheet = "nodes" | "inspector" | null;
type ExecutionView = "results" | "history" | Diagnostic;

export type BuilderState = Draft & {
  annotations: CanvasAnnotation[];
  selected: string;
  sheet: Sheet;
  view: ExecutionView;
  dirty: boolean;
  matchesCanvas: boolean;
  canUndo: boolean;
  canRedo: boolean;
  clipboard?: NodeGroup;
  preview: PreviewState;
  snapping: boolean;
  guides: Guide[];
  actions: {
    setPreview: (patch: Partial<PreviewState>) => void;
    clearPreview: () => void;
    addNote: (point: Tile["position"]) => void;
    groupSelection: () => void;
    updateAnnotation: (item: CanvasAnnotation, key?: string) => void;
    removeAnnotation: (id: string) => void;
    moveGroup: (id: string, delta: Tile["position"]) => void;
    selectGroup: (id: string) => void;
    selectAll: () => void;
    clearSelection: () => void;
    select: (id: string) => void;
    setSheet: (sheet: Sheet) => void;
    setView: (view: ExecutionView) => void;
    recover: (draft: Draft) => void;
    rename: (name: string) => void;
    beginAutosave: () => (name: string) => void;
    markSaved: (name: string) => void;
    showExecution: () => void;
    addNode: (node: Tile) => void;
    updateSelected: (data: Tile["data"]) => void;
    removeSelected: () => void;
    connect: (
      source: string,
      target: string,
      port: string,
      targetPort?: string,
    ) => boolean;
    onNodesChange: (
      changes: Parameters<OnNodesChange<Tile>>[0],
      zoom?: number,
    ) => void;
    autoLayout: () => boolean;
    arrange: (mode: Arrangement) => void;
    toggleSnapping: () => void;
    setGuides: (guides: Guide[]) => void;
    onEdgesChange: OnEdgesChange;
    finishEdit: () => void;
    undo: () => void;
    redo: () => void;
    copy: () => void;
    cut: () => void;
    paste: (at?: Tile["position"]) => boolean;
    insertOnEdge: (
      edgeId: string,
      kind: PlaygroundKind,
      port: string,
    ) => boolean;
    deleteEdge: (edgeId: string) => void;
    duplicate: (id?: string) => boolean;
  };
};

function selection(nodes: Tile[]) {
  const active = nodes.filter((n) => n.selected);
  return { nodes, selected: active.length === 1 ? active[0].id : "" };
}

function selectOne(nodes: Tile[], id: string) {
  return selection(nodes.map((n) => ({ ...n, selected: n.id === id })));
}

function clearEdges(edges: Draft["edges"]) {
  return edges.map((e) => (e.selected ? { ...e, selected: false } : e));
}

export function createBuilderStore(
  initial: Draft,
  view: ExecutionView = "results",
  onNodeAdded?: (kind: PlaygroundKind) => void,
) {
  const history = createEditorHistory();
  return createStore<BuilderState>()((set, get) => {
    function edit(
      patch: Partial<
        Draft & Pick<BuilderState, "selected" | "sheet" | "guides">
      >,
      key?: string,
      layoutOnly = false,
    ) {
      const state = get();
      if (patch.nodes && patch.nodes.length < state.nodes.length)
        patch.annotations = pruneGroups(state.annotations, patch.nodes);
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
      set({
        ...draft,
        guides: [],
        matchesCanvas: layoutOnly && get().matchesCanvas,
      });
    }
    function insert(group?: NodeGroup, at?: Tile["position"]) {
      const state = get();
      if (!group?.nodes.length || insertionIssue(state, group)) return false;
      const copies = duplicateGroup(group, state.nodes, undefined, at);
      edit({
        ...selection([
          ...state.nodes.map((n) => ({ ...n, selected: false })),
          ...copies.nodes.map((n) => ({ ...n, selected: true })),
        ]),
        edges: [...clearEdges(state.edges), ...copies.edges],
      });
      return true;
    }
    function copy() {
      const group = selectedGroup(get());
      if (group.nodes.length) {
        const { nodes, edges } = cleanDraft({ ...group, name: "" });
        set({ clipboard: structuredClone({ nodes, edges }) });
      }
    }
    return {
      ...initial,
      annotations: initial.annotations ?? [],
      preview: { source: "sample" },
      snapping: true,
      guides: [],
      ...selectOne(
        initial.nodes,
        initial.nodes.find((n) => n.data.kind === "condition")?.id ??
          initial.nodes[0]?.id ??
          "",
      ),
      sheet: null,
      view,
      dirty: false,
      matchesCanvas: true,
      canUndo: false,
      canRedo: false,
      actions: {
        setPreview: (patch) =>
          set((state) => ({
            preview: {
              ...state.preview,
              ...(patch.source ? { overrideInput: false } : {}),
              ...patch,
            },
          })),
        clearPreview: () => set({ preview: { source: "sample" } }),
        finishEdit: history.finish,
        addNote: ({ x, y }) => {
          const { annotations } = get();
          if (annotations.length >= 40) return;
          const note: CanvasAnnotation = {
            id: crypto.randomUUID(),
            type: "note",
            color: "amber",
            text: "",
            x,
            y,
            ...noteSize,
          };
          while (
            annotations.some(
              (a) => a.type === "note" && a.x === note.x && a.y === note.y,
            )
          ) {
            note.x += 28;
            note.y += 28;
          }
          edit({ annotations: [...annotations, note] }, undefined, true);
        },
        groupSelection: () => {
          const { nodes, annotations } = get();
          const nodeIds = nodes.filter((n) => n.selected).map((n) => n.id);
          if (!canGroup(nodes, annotations)) return;
          edit(
            {
              annotations: [
                ...annotations,
                {
                  type: "group",
                  id: crypto.randomUUID(),
                  title: "New group",
                  color: "sky",
                  nodeIds,
                },
              ],
            },
            undefined,
            true,
          );
        },
        updateAnnotation: (item, key) => {
          const { annotations } = get();
          const previous = annotations.find((a) => a.id === item.id);
          if (!previous || JSON.stringify(previous) === JSON.stringify(item))
            return;
          edit(
            {
              annotations: annotations.map((a) =>
                a.id === item.id ? item : a,
              ),
            },
            key,
            true,
          );
        },
        removeAnnotation: (id) => {
          const { annotations } = get();
          if (annotations.some((a) => a.id === id))
            edit(
              { annotations: annotations.filter((a) => a.id !== id) },
              undefined,
              true,
            );
        },
        selectGroup: (id) => {
          const { annotations, nodes, edges } = get();
          const group = annotations.find((a) => a.id === id);
          if (group?.type !== "group") return;
          history.finish();
          set({
            ...selection(
              nodes.map((n) => ({
                ...n,
                selected: group.nodeIds.includes(n.id),
              })),
            ),
            edges: clearEdges(edges),
          });
        },
        moveGroup: (id, delta) => {
          const { nodes, annotations } = get();
          const group = annotations.find((a) => a.id === id);
          if (group?.type !== "group" || (!delta.x && !delta.y)) return;
          edit(
            {
              nodes: nodes.map((n) =>
                group.nodeIds.includes(n.id)
                  ? {
                      ...n,
                      position: {
                        x: n.position.x + delta.x,
                        y: n.position.y + delta.y,
                      },
                    }
                  : n,
              ),
            },
            `drag:group:${id}`,
            true,
          );
        },
        undo: () => move("undo"),
        redo: () => move("redo"),
        copy,
        cut: () => {
          if (get().nodes.some((n) => n.selected)) {
            copy();
            get().actions.removeSelected();
          }
        },
        paste: (at) => insert(get().clipboard, at),
        insertOnEdge: (edgeId, kind, port) => {
          const id = crypto.randomUUID();
          const next = splitEdge(get(), edgeId, kind, port, id);
          if (!next) return false;
          edit({ ...selectOne(next.nodes, id), edges: clearEdges(next.edges) });
          onNodeAdded?.(kind);
          return true;
        },
        deleteEdge: (edgeId) => {
          const { edges } = get();
          const remaining = edges.filter((e) => e.id !== edgeId);
          if (remaining.length !== edges.length) edit({ edges: remaining });
        },
        duplicate: (id) =>
          insert(
            id
              ? { nodes: get().nodes.filter((n) => n.id === id), edges: [] }
              : selectedGroup(get()),
          ),
        clearSelection: () => {
          history.finish();
          set({
            ...selectOne(get().nodes, ""),
            edges: clearEdges(get().edges),
          });
        },
        selectAll: () => {
          history.finish();
          set({
            ...selection(get().nodes.map((n) => ({ ...n, selected: true }))),
            edges: clearEdges(get().edges),
          });
        },
        select: (selected) => {
          history.finish();
          set({
            ...selectOne(get().nodes, selected),
            ...(selected && { edges: clearEdges(get().edges) }),
          });
        },
        setSheet: (sheet) => set({ sheet }),
        setView: (view) => set({ view }),
        recover: (draft) => {
          const state = get();
          const patch = {
            ...cleanDraft(draft),
            annotations: draft.annotations ?? [],
            selected: "",
          };
          set({
            ...patch,
            ...history.record(state, { ...state, ...patch }, false),
            matchesCanvas: false,
            preview: { source: "sample" },
          });
        },
        rename: (name) => {
          if (name !== get().name) edit({ name }, "name");
        },
        beginAutosave: () => {
          const acknowledge = history.checkpoint();
          return (name) => {
            const dirty = acknowledge();
            set(dirty ? { dirty } : { name, dirty });
          };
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
          if (insertionIssue(get(), { nodes: [node], edges: [] })) return;
          edit({
            ...selectOne([...nodes, node], node.id),
            edges: clearEdges(get().edges),
          });
          onNodeAdded?.(node.data.kind);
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
          const before = ports(node.data.kind, node.data.config);
          const after = ports(data.kind, data.config);
          const changedPorts =
            before.length !== after.length ||
            before.some((id, i) => id !== after[i]);
          edit(
            {
              nodes: nodes.map((n) => (n.id === selected ? { ...n, data } : n)),
              ...(changedPorts
                ? {
                    edges: get().edges.filter(
                      (edge) =>
                        edge.source !== selected ||
                        after.includes(edge.sourceHandle ?? "out"),
                    ),
                  }
                : {}),
            },
            changedPorts ? undefined : `field:${selected}:${field}`,
          );
        },
        removeSelected: () => {
          const { nodes, edges } = get();
          const ids = new Set(nodes.filter((n) => n.selected).map((n) => n.id));
          if (!ids.size) {
            if (edges.some((e) => e.selected))
              edit({ edges: edges.filter((e) => !e.selected) });
            return;
          }
          edit({
            nodes: nodes.filter((n) => !ids.has(n.id)),
            edges: clearEdges(
              edges.filter((e) => !ids.has(e.source) && !ids.has(e.target)),
            ),
            selected: "",
            sheet: null,
          });
        },
        connect: (source, target, port, targetPort = "in") => {
          const { edges } = get();
          if (
            connectionIssue(serialize(get()), {
              source,
              target,
              sourcePort: port,
              targetPort,
            })
          )
            return false;
          edit({ edges: [...edges, wire(source, target, port, targetPort)] });
          return true;
        },
        toggleSnapping: () => set({ snapping: !get().snapping, guides: [] }),
        setGuides: (guides) => set({ guides }),
        autoLayout: () => {
          const state = get();
          const nodes = layoutWorkflow(state);
          if (!nodes) return false;
          if (nodes !== state.nodes)
            edit({ nodes, guides: [] }, undefined, true);
          return true;
        },
        arrange: (mode) => {
          const state = get();
          const nodes = arrangeSelection(state.nodes, mode);
          if (nodes !== state.nodes)
            edit({ nodes, guides: [] }, undefined, true);
        },
        onNodesChange: (changes, zoom) => {
          const state = get();
          let nodes = changes.applyTo(state.nodes);
          if (changes.getByType("remove").length) {
            const ids = new Set(nodes.map((n) => n.id));
            edit({
              ...selection(nodes),
              edges: state.edges.filter(
                (e) => ids.has(e.source) && ids.has(e.target),
              ),
            });
            return;
          }
          const positions = changes.getByType("position");
          const drag = positions.filter(
            (p) => p.position && p.dragging !== undefined,
          );
          let guides = state.guides;
          if (
            drag.length &&
            (drag.some((p) => p.dragging) ||
              state.nodes.some((n) => n.dragging))
          ) {
            const snapped = snapDrag(
              nodes,
              new Set(drag.map((p) => p.id)),
              state.snapping ? (zoom ?? 1) : 0,
            );
            nodes = snapped.nodes;
            guides = drag.some((p) => p.dragging) ? snapped.guides : [];
          }
          if (
            positions.length &&
            nodes.some(
              ({ position: p }, i) =>
                p.x !== state.nodes[i].position.x ||
                p.y !== state.nodes[i].position.y,
            )
          ) {
            edit(
              { ...selection(nodes), guides },
              positions[0].dragging === undefined
                ? undefined
                : "drag:selection",
              true,
            );
          } else set({ ...selection(nodes), guides });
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
