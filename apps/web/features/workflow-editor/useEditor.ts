import type {
  PlaygroundEntry,
  PlaygroundKind,
  PlaygroundResult,
  PlaygroundVersion,
} from "@workflow/contracts";
import {
  type Edge,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import { useEffect, useState } from "react";
import { enqueue, executeGraph, retryDelivery } from "../executions/actions";
import { useWorker } from "../executions/use-worker";
import { library, openWorkflow, publishDraft, saveDraft } from "./actions";
import {
  canConnect,
  catalog,
  type Draft,
  example,
  serialize,
  type Tile,
  tile,
  wire,
} from "./graph";

const storageKey = "workflow-playground-v1";
export const fitOptions = { padding: "7%" as const, maxZoom: 1.12 };
interface LocalDraft extends Draft {
  name?: string;
  version?: PlaygroundVersion | null;
  dirty?: boolean;
  runId?: string | null;
}

export function useEditor() {
  const flow = useReactFlow<Tile>();
  const [nodes, setNodes, onNodesChange] = useNodesState<Tile>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selected, select] = useState("");
  const [name, setName] = useState("Untitled workflow");
  const [version, setVersion] = useState<PlaygroundVersion | null>(null);
  const [entries, setEntries] = useState<PlaygroundEntry[]>([]);
  const [dirty, setDirty] = useState(true);
  const [runId, setRunId] = useState<string | null>(null);
  const worker = useWorker(runId);
  const [preview, setResult] = useState<PlaygroundResult | null>(null);
  const result = runId ? worker.result : preview;
  const [history, setHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);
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
    let draft: LocalDraft = example(media.matches);
    try {
      const text = localStorage.getItem(storageKey);
      if (text) {
        const value = JSON.parse(text) as Draft;
        if (
          Array.isArray(value.nodes) &&
          Array.isArray(value.edges) &&
          value.nodes.every((n) => Object.hasOwn(catalog, n.data.kind))
        )
          draft = value;
      }
    } catch {}
    setName(draft.name ?? "Untitled workflow");
    setVersion(draft.version ?? null);
    setDirty(draft.dirty ?? true);
    setRunId(draft.runId ?? null);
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
  }, [setNodes, setEdges]);

  useEffect(() => {
    if (!ready) return;
    const draft: LocalDraft = {
      name,
      version,
      dirty,
      runId,
      nodes: nodes.map(({ id, data, position }) => ({
        id,
        data,
        position,
        type: "tile",
      })),
      edges: edges.map((e) =>
        wire(e.source, e.target, e.sourceHandle ?? "out"),
      ),
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(draft));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [ready, nodes, edges, name, version, dirty, runId]);

  function changed() {
    setDirty(true);
    setRunId(null);
    setResult(null);
    setError("");
  }
  function reset(sample: boolean) {
    if (nodes.length && !window.confirm("Replace the current local draft?"))
      return;
    setName(sample ? "Example workflow" : "Untitled workflow");
    setVersion(null);
    const draft = sample ? example(vertical) : { nodes: [], edges: [] };
    setNodes(draft.nodes);
    setEdges(draft.edges);
    select(draft.nodes[0]?.id ?? "");
    changed();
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
  function connect(source: string, target: string, port: string) {
    if (edges.length >= 80) {
      setError("Use up to 80 connections.");
      return;
    }
    if (!canConnect(nodes, edges, source, target, port)) {
      setError(
        "Choose an unused input and avoid loops. Use Merge for multiple inputs.",
      );
      return;
    }
    setEdges((prev) => [...prev, wire(source, target, port)]);
    changed();
  }
  function removeNode() {
    setNodes((prev) => prev.filter((n) => n.id !== selected));
    setEdges((prev) =>
      prev.filter((e) => e.source !== selected && e.target !== selected),
    );
    select("");
    changed();
  }
  function removeEdge(id: string) {
    setEdges((prev) => prev.filter((e) => e.id !== id));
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
    await perform(async () => {
      const response = await openWorkflow(id);
      if ("error" in response) {
        setError(response.error);
        return;
      }
      const { nodes, edges, runId, ...info } = response;
      setNodes(
        nodes.map(({ kind, id, x, y, label, config }) => {
          const n = tile(kind, id, x, y, label);
          n.data.config = config;
          return n;
        }),
      );
      setEdges(edges.map((e) => wire(e.source, e.target, e.sourcePort)));
      select(nodes[0]?.id ?? "");
      setName(info.name);
      setVersion(info);
      setDirty(false);
      setResult(null);
      setRunId(runId);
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
    setVersion(response);
    setName(response.name);
    setDirty(false);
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
    setVersion(response);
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
    setResult(null);
    setRunId(response.runId);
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
    setRunId(null);
    setResult(null);
    setError("");
    try {
      const response = await executeGraph(serialize(nodes, edges));
      if ("error" in response) {
        setError(response.error);
        return;
      }
      setResult(response);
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
    setName,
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
    setRunId,
    setResult,
    setError,
  };
}
export type EditorState = ReturnType<typeof useEditor>;
