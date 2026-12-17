"use client";

import type {
  PlaygroundEntry,
  PlaygroundKind,
  PlaygroundResult,
  PlaygroundVersion,
} from "@workflow/contracts";
import {
  Background,
  Controls,
  type Edge,
  Handle,
  MarkerType,
  type NodeProps,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import {
  ArrowLeft,
  CheckCircle2,
  History,
  Play,
  Plus,
  Trash2,
  Unplug,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { executeGraph } from "../actions";
import {
  enqueue,
  library,
  openWorkflow,
  publishDraft,
  retryDelivery,
  saveDraft,
} from "./actions";
import {
  canConnect,
  catalog,
  type Draft,
  detail,
  example,
  kinds,
  operators,
  ports,
  serialize,
  type Tile,
  tile,
  usedEdge,
  wire,
} from "./graph";
import { RunHistory } from "./history";
import styles from "./playground.module.css";
import { useWorker } from "./use-worker";

function StepTile({ data }: NodeProps<Tile>) {
  const { kind, label, vertical, status, active } = data;
  const { icon: Icon, color } = catalog[kind];
  return (
    <div className={styles.tile} data-status={status} data-active={active}>
      {kind !== "manual" && (
        <Handle
          type="target"
          id="in"
          aria-label={`${label} input`}
          position={vertical ? Position.Top : Position.Left}
        />
      )}
      <div className={styles.glyph} style={{ background: `${color}16`, color }}>
        <Icon size={20} />
      </div>
      <div className={styles.content}>
        <strong>{label}</strong>
        <small>{detail(data)}</small>
      </div>
      {status === "succeeded" && (
        <CheckCircle2 className={styles.check} size={18} />
      )}
      {ports(kind).map((port, i) => {
        const offset = kind === "condition" ? (i ? "76%" : "24%") : "50%";
        return (
          <Handle
            type="source"
            id={port}
            key={port}
            position={vertical ? Position.Bottom : Position.Right}
            aria-label={`${label} ${port}`}
            style={{ [vertical ? "left" : "top"]: offset }}
          >
            {kind === "condition" && (
              <span className={vertical ? styles.below : styles.side}>
                {port}
              </span>
            )}
          </Handle>
        );
      })}
    </div>
  );
}
const nodeTypes = { tile: StepTile };
const storageKey = "workflow-playground-v1";
const fitOptions = { padding: "7%" as const, maxZoom: 1.12 };
export default function Playground() {
  return (
    <ReactFlowProvider>
      <Editor />
    </ReactFlowProvider>
  );
}

interface LocalDraft extends Draft {
  name?: string;
  version?: PlaygroundVersion | null;
  dirty?: boolean;
  runId?: string | null;
}

function Editor() {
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
  return (
    <main>
      {history && version && (
        <RunHistory
          workflow={version}
          close={() => setHistory(false)}
          onNewRun={(id, versionNo) => {
            if (
              !dirty &&
              version.published &&
              version.versionNo === versionNo
            ) {
              setRunId(id);
              setResult(null);
              setError("");
            }
          }}
        />
      )}
      <div className={styles.bar}>
        <Link href="/" aria-label="Back to editor">
          <ArrowLeft size={19} />
        </Link>
        <div className={styles.identity}>
          <input
            aria-label="Workflow name"
            maxLength={120}
            value={name}
            disabled={busy || !ready}
            onChange={(e) => {
              setName(e.target.value);
              changed();
            }}
          />
          <small aria-live="polite">
            {dirty
              ? version
                ? "Unsaved changes"
                : saved
                  ? "Local draft"
                  : "Unsaved draft"
              : version &&
                `${version.published ? "Published" : "Saved draft"} · v${version.versionNo}`}
          </small>
        </div>
        <select
          aria-label="Open saved workflow"
          value=""
          disabled={busy || !ready}
          onChange={(e) => void open(e.target.value)}
          onFocus={() =>
            void library()
              .then((items) => {
                if (Array.isArray(items)) setEntries(items);
              })
              .catch(() => {})
          }
        >
          <option value="" disabled>
            Open saved…
          </option>
          {entries.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
        <div className={styles.actions}>
          <button
            type="button"
            disabled={!ready || busy || !dirty || !name.trim()}
            className="outline"
            onClick={() => void perform(persist)}
          >
            Save
          </button>
          <button
            type="button"
            disabled={busy || dirty || !version || version.published}
            className="outline"
            onClick={() => void perform(publish)}
          >
            Publish
          </button>
          <button
            type="button"
            disabled={busy || !nodes.length || worker.pending}
            onClick={run}
          >
            Test workflow
          </button>
          <button
            type="button"
            className="primary"
            disabled={busy || dirty || !version?.published || worker.pending}
            onClick={() => void perform(execute)}
          >
            <Play size={15} fill="currentColor" />
            {worker.pending ? "Running…" : "Run workflow"}
          </button>
        </div>
      </div>
      <div className={styles.layout} inert={busy}>
        <div className={styles.canvas}>
          <div className={styles.toolbar}>
            <button type="button" onClick={() => reset(false)}>
              <Plus size={16} />
              New
            </button>
            <button type="button" onClick={() => reset(true)}>
              <Workflow size={16} />
              Load example
            </button>
            <button
              type="button"
              disabled={!version}
              title={
                version
                  ? "Execution history"
                  : "Save a workflow to view its history"
              }
              onClick={() => setHistory(true)}
            >
              <History size={16} />
              History
            </button>
          </div>
          {error && (
            <div role="alert" className={styles.error}>
              {error}
            </div>
          )}
          {ready && (
            <ReactFlow<Tile>
              key={String(vertical)}
              nodes={nodes.map((n) => ({
                ...n,
                data: {
                  ...n.data,
                  vertical,
                  active: n.id === selected,
                  status:
                    attempt(n.id)?.status ??
                    (result && !worker.pending ? "skipped" : "idle"),
                },
              }))}
              edges={edges.map((e) => {
                const color = usedEdge(result, e)
                  ? "#07966e"
                  : result
                    ? "#c4cad6"
                    : "#8670df";
                return {
                  ...e,
                  style: { stroke: color, strokeWidth: 2 },
                  markerEnd: { type: MarkerType.ArrowClosed, color },
                  animated: worker.pending,
                };
              })}
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={fitOptions}
              minZoom={0.12}
              onNodesChange={(changes) => {
                if (changes.getByType("position").some((c) => c.position))
                  changed();
                onNodesChange(changes);
              }}
              onEdgesChange={onEdgesChange}
              onDelete={changed}
              onConnect={({ source, target, sourceHandle }) =>
                connect(source, target, sourceHandle ?? "out")
              }
              onNodeClick={(_, n) => select(n.id)}
              onPaneClick={() => select("")}
              deleteKeyCode={["Backspace", "Delete"]}
            >
              <Background gap={20} color="#cbd1df" />
              <Controls showInteractive={false} />
            </ReactFlow>
          )}
          {!nodes.length && ready && (
            <div className={styles.empty}>
              <button
                type="button"
                className="outline"
                onClick={() => add("manual")}
              >
                <Plus />
                Add manual trigger
              </button>
            </div>
          )}
        </div>
        <div className={styles.panel}>
          <div>
            <h2>Add node</h2>
            <div className={styles.palette}>
              {kinds.map((k) => {
                const { icon: Icon, name, color } = catalog[k];
                return (
                  <button
                    key={k}
                    type="button"
                    className="outline"
                    disabled={
                      nodes.length >= 40 ||
                      (k === "manual" &&
                        nodes.some((n) => n.data.kind === "manual"))
                    }
                    onClick={() => add(k)}
                  >
                    <Icon size={17} color={color} />
                    {name}
                  </button>
                );
              })}
            </div>
            <p>Drag between ports or select a node to connect it below.</p>
          </div>
          {worker.offline && (
            <p role="alert">Run status unavailable. Reconnecting…</p>
          )}
          {result && (
            <section aria-live="polite">
              <h2>{runId ? "Worker run" : "Test run"}</h2>
              {runId && (
                <small>
                  Run {runId.slice(0, 8)} · {result.events.join(" → ")}
                </small>
              )}
              {result.errorMessage && <p role="alert">{result.errorMessage}</p>}
              {result.status === "queued" && (
                <>
                  <p>
                    Waiting for a worker. If the queue was offline, retry this
                    run.
                  </p>
                  <button
                    type="button"
                    className="outline"
                    onClick={() => void perform(execute)}
                  >
                    Retry delivery
                  </button>
                </>
              )}
              <p className={styles.summary} data-state={result.status}>
                {result.status} · {result.attempts.length} of {nodes.length}{" "}
                nodes · {result.durationMs} ms
              </p>
              {current && (
                <>
                  <strong>{label(selected)}</strong>
                  <pre>
                    {attempt(selected)
                      ? attempt(selected)?.status === "failed"
                        ? "Failed · check fields and data types"
                        : attempt(selected)?.status === "cancelled"
                          ? "Cancelled · no output"
                          : JSON.stringify(attempt(selected)?.output, null, 2)
                      : worker.pending
                        ? "Waiting for input"
                        : result.status === "cancelled"
                          ? "Did not run"
                          : "Skipped · no input"}
                  </pre>
                </>
              )}
            </section>
          )}
          {current && (
            <section key={selected} className={styles.settings}>
              <div className={styles.heading}>
                <h2>{catalog[kind].name}</h2>
                <button
                  type="button"
                  className="danger"
                  onClick={removeNode}
                  aria-label="Delete node"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <p>{catalog[kind].hint}</p>
              <label>
                Node name
                <input
                  value={current.data.label}
                  maxLength={46}
                  onChange={(e) => update("label", e.target.value)}
                />
              </label>
              {kind === "manual" && (
                <label>
                  Input JSON
                  <textarea
                    rows={5}
                    value={config.json}
                    onChange={(e) => update("json", e.target.value)}
                  />
                </label>
              )}
              {"field" in config && (
                <label>
                  Field
                  <input
                    value={config.field}
                    onChange={(e) => update("field", e.target.value)}
                  />
                </label>
              )}
              {"operator" in config && (
                <label>
                  Operation
                  <select
                    value={config.operator}
                    onChange={(e) => update("operator", e.target.value)}
                  >
                    {(kind === "math"
                      ? ["multiply", "add", "subtract"]
                      : ["gte", "lt", "equals"]
                    ).map((op) => (
                      <option key={op} value={op}>
                        {operators[op]}{" "}
                        {
                          (
                            {
                              multiply: "Multiply",
                              add: "Add",
                              subtract: "Subtract",
                              gte: "At least",
                              lt: "Less than",
                              equals: "Equals",
                            } as Record<string, string>
                          )[op]
                        }
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {"value" in config && (
                <label>
                  Value
                  <input
                    value={config.value}
                    onChange={(e) => update("value", e.target.value)}
                  />
                </label>
              )}
              {ports(kind).map((port) => {
                const choices = nodes.filter((n) =>
                  canConnect(nodes, edges, selected, n.id, port),
                );
                return (
                  <label key={port}>
                    Connect {port === "out" ? "output" : port} to
                    <select
                      value=""
                      onChange={(e) => connect(selected, e.target.value, port)}
                    >
                      <option value="">
                        {choices.length
                          ? "Choose a node…"
                          : "Add another node first"}
                      </option>
                      {choices.map((n) => (
                        <option key={n.id} value={n.id}>
                          {label(n.id)}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
              {edges
                .filter((e) => e.source === selected || e.target === selected)
                .map((e) => (
                  <button
                    type="button"
                    key={e.id}
                    onClick={() => removeEdge(e.id)}
                    title="Remove connection"
                  >
                    <span>
                      {label(e.source)} ({e.sourceHandle}) → {label(e.target)}
                    </span>
                    <Unplug size={15} />
                  </button>
                ))}
            </section>
          )}
          {result && (
            <section>
              <h2>Node status</h2>
              {nodes.map((n) => (
                <button
                  type="button"
                  key={n.id}
                  aria-pressed={selected === n.id}
                  onClick={() => select(n.id)}
                >
                  <span>{label(n.id)}</span>
                  <small data-state={attempt(n.id)?.status}>
                    {attempt(n.id)?.status ??
                      (worker.pending
                        ? "waiting"
                        : result.status === "cancelled"
                          ? "not run"
                          : "skipped")}
                  </small>
                </button>
              ))}
            </section>
          )}
          <p className={styles.note}>
            Save a draft, publish it, then run it on a worker. Tests are
            temporary. Keep secrets out of drafts and run data.
          </p>
        </div>
      </div>
    </main>
  );
}
