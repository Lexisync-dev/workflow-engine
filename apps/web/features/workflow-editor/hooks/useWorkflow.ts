import type {
  PlaygroundEntry,
  PlaygroundKind,
  SavedPlayground,
} from "@workflow/contracts";
import {
  type Edge,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import { useRouter } from "next/navigation";
import { useEffect, useReducer, useState } from "react";
import { enqueue, executeGraph, retryDelivery } from "../../executions/actions";
import { useExecution } from "../../executions/hooks/useExecution";
import { library, openWorkflow, publishDraft, saveDraft } from "../actions";
import { initialSession, sessionReducer } from "../store/editor.store";
import {
  type Creation,
  type LocalDraft,
  readDraft,
  storageKey,
} from "../utils/drafts";
import {
  catalog,
  example,
  serialize,
  type Tile,
  tile,
  wire,
} from "../utils/graph";
import { starter } from "../utils/layout";
import { useAutoSave } from "./useAutoSave";
import { useConnections } from "./useConnections";
export const fitOptions = { padding: "7%" as const, maxZoom: 1.12 };
export function useWorkflow(
  initial?: SavedPlayground,
  showHistory = false,
  creation?: Creation,
) {
  const router = useRouter();
  const draftKey =
    creation?.key ?? (initial ? `${storageKey}:${initial.id}` : storageKey);
  const flow = useReactFlow<Tile>();
  const [nodes, setNodes, onNodesChange] = useNodesState<Tile>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selected, select] = useState("");
  const [{ name, version, dirty, runId, preview }, dispatch] = useReducer(
    sessionReducer,
    initialSession,
  );
  const worker = useExecution(runId);
  const [entries, setEntries] = useState<PlaygroundEntry[]>([]);
  const result = runId ? worker.result : preview;
  const [history, setHistory] = useState(showHistory);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  const [vertical, setVertical] = useState(false);
  const current = nodes.find((n) => n.id === selected);
  const attempt = (id: string) =>
    result?.attempts.find((a) => a.nodeKey === id);
  function fit() {
    requestAnimationFrame(() => void flow.fitView(fitOptions));
  }
  useEffect(() => {
    const media = window.matchMedia("(max-width:640px)");
    const sync = () => setVertical(media.matches);
    sync();
    media.addEventListener("change", sync);
    let draft: LocalDraft = initial
      ? fromSaved(initial)
      : creation
        ? (creation.restored ?? starter(media.matches, creation.template))
        : example(media.matches);
    if (!creation) {
      try {
        const value = readDraft(localStorage.getItem(draftKey));
        if (
          value &&
          (!initial || (value.version?.id === initial.id && value.dirty))
        )
          draft = value;
      } catch {}
    }
    dispatch({ type: "restore", draft });
    void library()
      .then((items) => {
        if ("error" in items) setError(items.error);
        else setEntries(items);
      })
      .catch(() => setError("Could not load saved workflows."));
    setNodes(draft.nodes);
    setEdges(draft.edges);
    select(draft.nodes[0]?.id ?? "");
    setReady(true);
    return () => media.removeEventListener("change", sync);
  }, [setNodes, setEdges, initial, draftKey, creation]);

  const saved = useAutoSave({
    draftKey,
    ready,
    nodes,
    edges,
    name,
    version,
    dirty,
    runId,
  });
  function changed() {
    dispatch({ type: "edit" });
    setError("");
  }
  function reset(sample: boolean) {
    if (nodes.length && !window.confirm("Replace the current local draft?"))
      return;
    dispatch({ type: "reset", sample });
    const draft = sample ? example(vertical) : { nodes: [], edges: [] };
    setNodes(draft.nodes);
    setEdges(draft.edges);
    select(draft.nodes[0]?.id ?? "");
    setError("");
    fit();
  }
  function add(kind: PlaygroundKind) {
    const id = crypto.randomUUID();
    const anchor = current ?? nodes.at(-1);
    let x = (anchor?.position.x ?? 0) + (anchor && !vertical ? 285 : 0);
    let y = (anchor?.position.y ?? 0) + (anchor && vertical ? 160 : 0);
    while (
      nodes.some(
        (n) =>
          Math.abs(n.position.x - x) < 220 && Math.abs(n.position.y - y) < 110,
      )
    ) {
      if (vertical) x += 230;
      else y += 140;
    }
    const count = nodes.filter((n) => n.data.kind === kind).length;
    const node = tile(
      kind,
      id,
      x,
      y,
      catalog[kind].name + (count ? ` ${count + 1}` : ""),
    );
    setNodes((prev) => [...prev, node]);
    select(id);
    changed();
    fit();
  }
  function update(key: string, value: string) {
    setNodes((prev) =>
      prev.map((n) =>
        n.id !== selected
          ? n
          : {
              ...n,
              data:
                key === "label"
                  ? { ...n.data, label: value }
                  : { ...n.data, config: { ...n.data.config, [key]: value } },
            },
      ),
    );
    changed();
  }
  const { connect, removeEdge } = useConnections(
    nodes,
    edges,
    setEdges,
    changed,
    setError,
  );
  function removeNode() {
    setNodes((prev) => prev.filter((n) => n.id !== selected));
    setEdges((prev) =>
      prev.filter((e) => e.source !== selected && e.target !== selected),
    );
    select("");
    changed();
  }
  async function perform(action: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch {
      setError(
        "Connection interrupted. Reopen the workflow to verify its status.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function open(id: string) {
    if (
      !id ||
      (dirty &&
        !window.confirm(
          "Replace your unsaved changes with this saved workflow?",
        ))
    )
      return;
    if (creation || (initial && initial.id !== id)) {
      router.push(`/workflows/${id}`);
      return;
    }
    await perform(async () => {
      const response = await openWorkflow(id);
      if ("error" in response) {
        setError(response.error);
        return;
      }
      const draft = fromSaved(response);
      setNodes(draft.nodes);
      setEdges(draft.edges);
      select(draft.nodes[0]?.id ?? "");
      dispatch({ type: "restore", draft });
      fit();
    });
  }
  async function persist() {
    const response = await saveDraft(
      {
        name,
        nodes: nodes.map(({ id, position, data: { label, kind, config } }) => ({
          id,
          ...position,
          label,
          kind,
          config,
        })),
        edges: serialize(nodes, edges).edges,
      },
      version,
    );
    if ("error" in response) {
      setError(response.error);
      return;
    }
    dispatch({ type: "saved", version: response });
    if (creation) {
      try {
        localStorage.removeItem(draftKey);
      } catch {
        /* A successful server save still takes precedence. */
      }
      router.replace(`/workflows/${response.id}`);
      return;
    }
    setEntries((prev) => [
      { id: response.id, name: response.name },
      ...prev.filter((e) => e.id !== response.id),
    ]);
  }
  async function publish() {
    if (!version || dirty) return;
    const response = await publishDraft(version);
    if ("error" in response) {
      setError(response.error);
      return;
    }
    dispatch({ type: "saved", version: response });
  }
  async function execute() {
    if (!version?.published || dirty) return;
    const response =
      runId && worker.pending
        ? await retryDelivery(runId)
        : await enqueue(version.versionId);
    if ("error" in response) {
      setError(response.error);
      return;
    }
    dispatch({
      type: "track",
      runId: response.runId,
      versionNo: version.versionNo,
    });
    if (!response.dispatched)
      setError(
        "Run saved. Queue delivery unconfirmed. Retry delivery when Redis is online.",
      );
  }
  useEffect(() => {
    if (worker.result && !worker.pending) {
      const failed = worker.result.attempts.find(
        (a) => a.status === "failed" || a.status === "cancelled",
      );
      if (worker.result.status === "cancelled") setError("");
      select(
        failed?.nodeKey ?? Object.keys(worker.result.output ?? {})[0] ?? "",
      );
    }
  }, [worker.result, worker.pending]);

  async function run() {
    setBusy(true);
    dispatch({ type: "preview", result: null });
    setError("");
    try {
      const response = await executeGraph(serialize(nodes, edges));
      if ("error" in response) {
        setError(response.error);
        return;
      }
      dispatch({ type: "preview", result: response });
      const failed = response.attempts.find((a) => a.status === "failed");
      const leaf = Object.keys(response.output ?? {})[0];
      select(
        failed?.nodeKey ?? leaf ?? response.attempts.at(-1)?.nodeKey ?? "",
      );
      if (failed)
        setError("This node failed. Check its input fields and data types.");
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const kind = current?.data.kind ?? "manual";
  const config: Record<string, string> = current?.data.config ?? {};
  const label = (id: string) =>
    nodes.find((n) => n.id === id)?.data.label || "Untitled";
  return {
    nodes,
    select,
    name,
    rename: (name: string) => {
      dispatch({ type: "edit", name });
      setError("");
    },
    version,
    entries,
    setEntries,
    dirty,
    busy,
    ready,
    saved,
    worker,
    changed,
    perform,
    open,
    persist,
    publish,
    execute,
    run,
    label,
    onNodesChange,
    edges,
    onEdgesChange,
    selected,
    history,
    setHistory,
    error,
    vertical,
    result,
    attempt,
    reset,
    add,
    connect,
    current,
    update,
    removeNode,
    removeEdge,
    kind,
    config,
    runId,
    direct: !!initial || !!creation,
    trackRun: (id: string, versionNo: number) => {
      if (!dirty && version?.published && version.versionNo === versionNo)
        setError("");
      dispatch({ type: "track", runId: id, versionNo });
    },
  };
}
export type EditorState = ReturnType<typeof useWorkflow>;

function fromSaved({
  nodes,
  edges,
  runId,
  ...version
}: SavedPlayground): LocalDraft {
  return {
    name: version.name,
    version,
    dirty: false,
    runId,
    nodes: nodes.map(({ kind, id, x, y, label, config }) => {
      const n = tile(kind, id, x, y, label);
      n.data.config = config;
      return n;
    }),
    edges: edges.map((e) => wire(e.source, e.target, e.sourcePort)),
  };
}
