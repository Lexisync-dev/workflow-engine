"use client";

import type { Workflow } from "@workflow/contracts";
import { chainEdges } from "@workflow/graph";
import {
  Background,
  Controls,
  type Edge,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import {
  Blocks,
  Check,
  ChevronDown,
  CircleHelp,
  FlaskConical,
  FolderOpen,
  GripVertical,
  ListRestart,
  Menu,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { changeWorkflow } from "./actions";
import { canLink, chain, layout, type Step, step, wire } from "./graph";
import { PromptNode, templates } from "./steps";

const nodeTypes = { step: PromptNode };
const edgeOptions = {
  style: { stroke: "#8372e9", strokeWidth: 2 },
  markerEnd: {
    type: MarkerType.ArrowClosed,
    color: "#8372e9",
    width: 16,
    height: 16,
  },
};
const example = {
  id: "",
  name: "Content repurposing",
  description: "Turn an article into a social post.",
  steps: templates.slice(1, 4).map((t) => t.text),
};
const blank = { id: "", name: "Untitled workflow", description: "", steps: [] };
type Draft = typeof example;
type Modal = "details" | "library" | "help" | "delete" | Step;
const fitOptions = { padding: "7%" as const, maxZoom: 1.08 };

function initialGraph(draft: Draft, vertical: boolean) {
  const nodes = draft.steps.map((prompt, i) =>
    step(String(i), prompt, layout(i, vertical), vertical),
  );
  return {
    nodes,
    edges: chainEdges(nodes.map((n) => n.id)).map(({ source, target }) =>
      wire(source, target),
    ),
  };
}

export function Builder({ workflows }: { workflows: Workflow[] | null }) {
  return (
    <ReactFlowProvider>
      <Canvas workflows={workflows} />
    </ReactFlowProvider>
  );
}

function Canvas({ workflows }: { workflows: Workflow[] | null }) {
  const flow = useReactFlow<Step>();
  const [vertical] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(max-width:640px)").matches,
  );
  const [initial] = useState(() => initialGraph(example, vertical));
  const layoutKey = (id: string) =>
    `layout:${vertical ? "vertical" : "horizontal"}:${id}`;
  const [draft, setDraft] = useState<Draft>(example);
  const [nodes, setNodes, onNodesChange] = useNodesState<Step>(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.edges);
  const [modal, setModal] = useState<Modal | null>(null);
  const [remove, setRemove] = useState<Workflow | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [drawer, setDrawer] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const ordered = chain(nodes, edges);
  const active = edges.find((e) => e.selected);
  const choices = templates.filter((t) =>
    t.name.toLowerCase().includes(search.toLowerCase()),
  );
  useEffect(() => {
    if (modal) dialog.current?.showModal();
  }, [modal]);
  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function open(value: Modal | null) {
    setError("");
    setModal(value);
    setDrawer(false);
  }
  function fit() {
    requestAnimationFrame(
      () => void flow.fitView({ ...fitOptions, duration: 300 }),
    );
  }
  function changed() {
    setDirty(true);
    setError("");
  }
  function load(value: Draft) {
    if (dirty && !window.confirm("Discard your unsaved changes?")) return;
    const graph = initialGraph(value, vertical);
    if (value.id) {
      try {
        const positions = JSON.parse(
          localStorage.getItem(layoutKey(value.id)) ?? "[]",
        );
        for (const [i, node] of graph.nodes.entries()) {
          const pos = positions?.[i];
          if (Number.isFinite(pos?.x) && Number.isFinite(pos?.y))
            node.position = pos;
        }
      } catch {
        /* Fall back to the generated layout when storage is unavailable. */
      }
    }
    setNodes(graph.nodes);
    setEdges(graph.edges);
    setDraft(value);
    setDirty(false);
    open(null);
    fit();
  }

  function add(prompt: string, position?: Step["position"]) {
    if (nodes.length >= 50) {
      setError("A workflow can contain up to 50 prompts.");
      return;
    }
    const last = ordered?.at(-1);
    const node = step(
      crypto.randomUUID(),
      prompt,
      position ??
        (last
          ? vertical
            ? { x: last.position.x, y: last.position.y + 215 }
            : { x: last.position.x + 350, y: last.position.y === 0 ? 145 : 0 }
          : layout(nodes.length, vertical)),
      vertical,
    );
    if (!prompt) {
      open(node);
      return;
    }
    setNodes((ns) => [...ns, node]);
    if (last) setEdges((es) => [...es, wire(last.id, node.id)]);
    setDrawer(false);
    changed();
    if (!position) fit();
  }

  function deleteNode(id: string) {
    const before = edges.find((e) => e.target === id);
    const after = edges.find((e) => e.source === id);
    const remaining = edges.filter((e) => e.source !== id && e.target !== id);
    if (before && after) remaining.push(wire(before.source, after.target));
    setEdges(remaining);
    setNodes((ns) => ns.filter((n) => n.id !== id));
    open(null);
    changed();
  }

  async function persist(deleting = false) {
    if (busy) return;
    if (!deleting) {
      if (!draft.name.trim()) {
        open("details");
        return;
      }
      if (!ordered) {
        setError("Connect every prompt in one chain before saving.");
        return;
      }
      const empty = ordered.find((n) => !n.data.prompt.trim());
      if (empty) {
        open(empty);
        setError("Enter a prompt before saving.");
        return;
      }
    }
    const form = new FormData();
    form.set("action", deleting ? "delete" : "save");
    form.set("id", deleting ? (remove?.id ?? "") : draft.id);
    form.set("name", draft.name);
    form.set("description", draft.description);
    for (const n of ordered ?? []) form.append("step", n.data.prompt);
    setBusy(true);
    setError("");
    try {
      const result = await changeWorkflow(form);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      if (result.workflow) {
        setDraft(result.workflow);
        setDirty(false);
        try {
          localStorage.setItem(
            layoutKey(result.workflow.id),
            JSON.stringify(ordered?.map((n) => n.position)),
          );
        } catch {
          setError(
            "Workflow saved. Browser storage is unavailable for the layout.",
          );
        }
      } else {
        if (draft.id === remove?.id) {
          setDraft(blank);
          setNodes([]);
          setEdges([]);
          setDirty(false);
        }
        open("library");
      }
    } catch {
      setError("Unable to confirm changes. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <header>
        <button
          type="button"
          className="mobile icon"
          aria-label="Step library"
          onClick={() => setDrawer(!drawer)}
        >
          <Menu />
        </button>
        <div className="brand">
          <span>
            <Blocks size={22} />
          </span>
          <strong>Workflow Engine</strong>
        </div>
        <button
          type="button"
          className="library"
          aria-label="Open workflows"
          onClick={() => open("library")}
          disabled={busy}
        >
          <FolderOpen />
          <span>Workflows</span>
          <ChevronDown size={15} />
        </button>
        <div className="spacer" />
        <a
          className="lab-link"
          target="_blank"
          rel="noreferrer"
          href="/playground"
          aria-label="Open engine playground in a new tab"
        >
          <FlaskConical size={17} />
          <span>Playground</span>
        </a>
        <span className="status" data-online={!!workflows}>
          {workflows ? "API connected" : "API offline"}
        </span>
        <button
          type="button"
          className="outline"
          onClick={() => load(blank)}
          disabled={busy}
          aria-label="New workflow"
        >
          <Plus />
          <span>New workflow</span>
        </button>
        <button
          type="button"
          className="primary"
          disabled={busy}
          onClick={() => persist()}
        >
          <Save />
          {busy ? "Working…" : "Save workflow"}
        </button>
      </header>
      <div className="workspace" inert={busy}>
        <aside className={drawer ? "expanded" : ""}>
          <h2>Step library</h2>
          <label className="search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Search steps"
              aria-label="Search steps"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <div className="caption">AI prompts</div>
          <div className="tools">
            {choices.map(({ icon: Icon, name, tone, text, hint }) => (
              <button
                type="button"
                className="tool"
                key={name}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("application/workflow-step", name);
                  e.dataTransfer.effectAllowed = "copy";
                }}
                onClick={() => add(text)}
              >
                <span className={`symbol ${tone}`}>
                  <Icon />
                </span>
                <span>
                  <b>{name}</b>
                  <small>{hint}</small>
                </span>
                <GripVertical size={16} />
              </button>
            ))}
            {!choices.length && <p>No matching steps.</p>}
          </div>
          <button type="button" className="help" onClick={() => open("help")}>
            <CircleHelp />
            Canvas guide
          </button>
        </aside>
        <div className="canvas">
          <div className="titlebar">
            <button
              type="button"
              onClick={() => open("details")}
              className="title"
              aria-label="Edit workflow details"
            >
              <strong>{draft.name}</strong>
              <Pencil size={15} />
            </button>
            <span className="badge">
              {dirty ? (
                "Unsaved"
              ) : draft.id ? (
                <>
                  <Check size={14} /> Saved
                </>
              ) : draft === example ? (
                "Example"
              ) : (
                "Draft"
              )}
            </span>
            <div className="spacer" />
            <button
              type="button"
              className="outline"
              title="Auto layout"
              aria-label="Auto layout"
              disabled={!nodes.length}
              onClick={() => {
                setNodes(
                  (ordered ?? nodes).map((n, i) => ({
                    ...n,
                    position: layout(i, vertical),
                  })),
                );
                changed();
                fit();
              }}
            >
              <ListRestart />
              <span>Auto layout</span>
            </button>
          </div>
          <ReactFlow<Step>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            defaultEdgeOptions={edgeOptions}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeDragStop={changed}
            onDelete={changed}
            onNodeClick={(_, node) => open(node)}
            onPaneClick={() => {
              setDrawer(false);
              setError("");
            }}
            onConnect={(connection) => {
              setEdges((es) => [
                ...es,
                wire(connection.source, connection.target),
              ]);
              changed();
            }}
            isValidConnection={(c) => canLink(edges, c.source, c.target)}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
            }}
            onDrop={(e) => {
              e.preventDefault();
              const template = templates.find(
                (t) =>
                  t.name ===
                  e.dataTransfer.getData("application/workflow-step"),
              );
              if (template) {
                const pos = flow.screenToFlowPosition({
                  x: e.clientX,
                  y: e.clientY,
                });
                add(template.text, { x: pos.x - 125, y: pos.y - 70 });
              }
            }}
            fitView
            fitViewOptions={fitOptions}
            minZoom={0.08}
            maxZoom={2}
            deleteKeyCode={["Delete", "Backspace"]}
          >
            <Background gap={20} size={1.1} color="#d5d7e3" />
            <Controls showInteractive={false} fitViewOptions={fitOptions} />
            <MiniMap
              pannable
              zoomable
              nodeColor="#b7afea"
              maskColor="rgba(225,226,243,.45)"
              position="bottom-right"
            />
          </ReactFlow>
          {!nodes.length && (
            <div className="empty">
              <span className="symbol purple">
                <Blocks />
              </span>
              <h2>Add your first step</h2>
              <p>Choose a prompt from the step library.</p>
              <button type="button" className="primary" onClick={() => add("")}>
                <Plus />
                Custom prompt
              </button>
            </div>
          )}
          {!modal && (
            <div className="feedback">
              {error ? (
                <span role="alert">{error}</span>
              ) : active ? (
                <button
                  type="button"
                  onClick={() => {
                    setEdges(edges.filter((e) => e.id !== active.id));
                    changed();
                  }}
                >
                  <Trash2 />
                  Disconnect steps
                </button>
              ) : !ordered ? (
                <span>
                  Drag between handles to connect all steps in one chain.
                </span>
              ) : nodes.length > 0 ? (
                <span className="edit-hint">
                  {nodes.length} {nodes.length === 1 ? "step" : "steps"} · Click
                  a step to edit
                </span>
              ) : null}
            </div>
          )}
        </div>
      </div>
      {modal && (
        <dialog
          ref={dialog}
          aria-labelledby="dialog-title"
          onCancel={(e) => {
            e.preventDefault();
            if (!busy) open(null);
          }}
        >
          <div className="row">
            <h2 id="dialog-title">
              {modal === "library"
                ? "Workflows"
                : modal === "delete"
                  ? "Delete workflow?"
                  : modal === "details"
                    ? "Workflow details"
                    : modal === "help"
                      ? "Canvas guide"
                      : "Edit prompt"}
            </h2>
            <button
              className="icon"
              type="button"
              aria-label="Close"
              disabled={busy}
              onClick={() => open(null)}
            >
              <X />
            </button>
          </div>
          {modal === "library" ? (
            <>
              <button
                type="button"
                className="outline"
                onClick={() => load(blank)}
              >
                <Plus />
                New workflow
              </button>
              <button
                type="button"
                className="entry"
                onClick={() => load(example)}
              >
                {example.name}
                <small>Example · 3 steps</small>
              </button>
              <div className="caption">Saved workflows</div>
              {workflows?.map((w) => (
                <div className="row item" key={w.id}>
                  <button
                    type="button"
                    className="entry"
                    onClick={() => load(w)}
                  >
                    {w.name}
                    <small>
                      {w.steps.length} steps · Updated{" "}
                      {w.updatedAt.slice(0, 10)}
                    </small>
                  </button>
                  <button
                    type="button"
                    className="icon danger"
                    aria-label={`Delete ${w.name}`}
                    onClick={() => {
                      setRemove(w);
                      open("delete");
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              {!workflows?.length && (
                <p>
                  {workflows
                    ? "No saved workflows yet."
                    : "API unavailable. Start the API and refresh."}
                </p>
              )}
            </>
          ) : modal === "delete" ? (
            <>
              <p>
                Delete “{remove?.name}” and all its prompts? This cannot be
                undone.
              </p>
              <footer>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => open("library")}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="destructive"
                  disabled={busy}
                  onClick={() => persist(true)}
                >
                  Delete workflow
                </button>
              </footer>
            </>
          ) : modal === "help" ? (
            <>
              <p>
                Click or drag a library step onto the canvas. New steps attach
                to the end of a connected chain. Click a card to edit its
                prompt.
              </p>
              <p>
                Select a wire to disconnect it. Drag from an output dot to an
                input dot to reconnect. Each step accepts one input and one
                output.
              </p>
              <p>
                Scroll to zoom and drag the background to pan. Save stores the
                ordered prompts on the server and the layout in this browser.
                Execution is not available yet.
              </p>
            </>
          ) : (
            <form
              key={typeof modal === "string" ? modal : modal.id}
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                if (modal === "details") {
                  const name = String(form.get("name")).trim();
                  if (!name) {
                    setError("Enter a name.");
                    return;
                  }
                  setDraft({
                    ...draft,
                    name,
                    description: String(form.get("description")).trim(),
                  });
                } else {
                  const prompt = String(form.get("prompt")).trim();
                  if (!prompt) {
                    setError("Enter a prompt.");
                    return;
                  }
                  if (!nodes.some((n) => n.id === modal.id)) {
                    add(prompt, modal.position);
                    fit();
                  } else
                    setNodes((ns) =>
                      ns.map((n) =>
                        n.id === modal.id
                          ? { ...n, data: { ...n.data, prompt } }
                          : n,
                      ),
                    );
                }
                open(null);
                changed();
              }}
            >
              {modal === "details" ? (
                <>
                  <label>
                    Name
                    <input
                      name="name"
                      required
                      maxLength={120}
                      defaultValue={draft.name}
                    />
                  </label>
                  <label>
                    Description
                    <textarea
                      name="description"
                      maxLength={1000}
                      defaultValue={draft.description}
                      rows={4}
                    />
                  </label>
                </>
              ) : (
                <label>
                  Instructions
                  <textarea
                    name="prompt"
                    required
                    maxLength={4000}
                    rows={7}
                    defaultValue={modal.data.prompt}
                    placeholder="What should this step do?"
                  />
                </label>
              )}
              <footer>
                {modal !== "details" &&
                  nodes.some((n) => n.id === modal.id) && (
                    <button
                      type="button"
                      className="danger"
                      onClick={() => deleteNode(modal.id)}
                    >
                      <Trash2 />
                      Remove
                    </button>
                  )}
                <div className="spacer" />
                <button type="button" onClick={() => open(null)}>
                  Cancel
                </button>
                <button type="submit" className="primary">
                  Apply
                </button>
              </footer>
            </form>
          )}
          {error && <p role="alert">{error}</p>}
        </dialog>
      )}
    </main>
  );
}
