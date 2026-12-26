import { cleanDraft, type Draft } from "../model/graph";

type EditorDraft = Draft & { selected: string };
type Snapshot = EditorDraft & { revision: number; graphRevision: number };
const limit = 80;

// Within one typing or drag gesture the node order and edges cannot change.
function reverted(before: Snapshot, next: Draft) {
  return (
    before.name === next.name &&
    (before.annotations === next.annotations ||
      JSON.stringify(before.annotations ?? []) ===
        JSON.stringify(next.annotations ?? [])) &&
    before.nodes.every((node, index) => {
      const { position, data } = next.nodes[index];
      return (
        node.position.x === position.x &&
        node.position.y === position.y &&
        (node.data === data ||
          JSON.stringify(node.data) === JSON.stringify(data))
      );
    })
  );
}

// Only draft data and the node selection travel through history. Immutable node
// data is shared across snapshots, without React Flow measurements or drag flags.
export function createEditorHistory() {
  const past: Snapshot[] = [];
  const future: Snapshot[] = [];
  let group: string | undefined;
  let lastEdit = 0;
  let sequence = 0;
  let revision = 0;
  let saved = 0;
  let graphRevision = 0;
  function snapshot(state: EditorDraft): Snapshot {
    const draft = cleanDraft(state);
    for (const [index, node] of state.nodes.entries()) {
      if (node.selected) draft.nodes[index].selected = true;
    }
    return {
      ...draft,
      selected: state.selected,
      revision,
      graphRevision,
    };
  }
  function flags() {
    return {
      dirty: revision !== saved,
      canUndo: past.length > 0,
      canRedo: future.length > 0,
    };
  }
  return {
    finish() {
      group = undefined;
    },
    checkpoint() {
      group = undefined;
      const sent = revision;
      return () => {
        saved = sent;
        return flags().dirty;
      };
    },
    save() {
      group = undefined;
      saved = revision;
    },
    record(state: EditorDraft, next: Draft, layoutOnly: boolean, key?: string) {
      const now = performance.now();
      if (
        !key ||
        group !== key ||
        (!key.startsWith("drag:") && now - lastEdit > 750)
      ) {
        past.push(snapshot(state));
        if (past.length > limit) past.shift();
        revision = ++sequence;
      } else {
        const start = past.at(-1);
        if (start && reverted(start, next)) {
          past.pop();
          revision = start.revision;
          graphRevision = start.graphRevision;
          group = undefined;
          return flags();
        }
      }
      if (!layoutOnly) graphRevision = revision;
      lastEdit = now;
      group = key;
      future.length = 0;
      return flags();
    },
    move(state: EditorDraft, direction: "undo" | "redo") {
      const [from, to] = direction === "undo" ? [past, future] : [future, past];
      const next = from.pop();
      if (!next) return;
      group = undefined;
      to.push(snapshot(state));
      const layoutOnly = graphRevision === next.graphRevision;
      revision = next.revision;
      graphRevision = next.graphRevision;
      const { name, nodes, edges, selected, annotations = [] } = next;
      return {
        name,
        nodes,
        edges,
        selected,
        annotations,
        ...flags(),
        layoutOnly,
      };
    },
  };
}
