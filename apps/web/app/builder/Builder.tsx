"use client";
import type { PlaygroundKind, PlaygroundResult } from "@workflow/contracts";
import {
  Button,
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  toast,
  useDefaultLayout,
  usePanelRef,
} from "@workflow/ui";
import {
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import {
  ArrowLeft,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Pencil,
  Play,
  Save,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ThemeToggle } from "../../components/ThemeToggle";
import { testWorkflow } from "./actions";
import s from "./builder.module.css";
import { Canvas, fitOptions } from "./Canvas";
import {
  cleanDraft,
  draftKey,
  example,
  restore,
  serialize,
  type Tile,
  tile,
  wire,
} from "./graph";
import { Inspector, Palette } from "./Nodes";
import { Results } from "./Results";

function usePanel() {
  const ref = usePanelRef();
  const [open, setOpen] = useState(true);
  const expand = () => ref.current?.expand();
  const collapse = () => ref.current?.collapse();
  return {
    open,
    expand,
    collapse,
    toggle: () => (open ? collapse() : expand()),
    props: {
      panelRef: ref,
      collapsible: true,
      onResize: ({ inPixels }: { inPixels: number }) => setOpen(inPixels > 0),
    },
  };
}
export function Builder() {
  const [compact, setCompact] = useState<boolean>();
  useEffect(() => {
    const media = window.matchMedia("(max-width: 920px)");
    const sync = () => setCompact(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  if (compact === undefined)
    return (
      <main className="grid min-h-dvh place-items-center" aria-busy="true">
        Opening builder…
      </main>
    );
  return (
    <ReactFlowProvider>
      <Workspace compact={compact} />
    </ReactFlowProvider>
  );
}
function Workspace({ compact }: { compact: boolean }) {
  const [initial] = useState(() => {
    try {
      const text = localStorage.getItem(draftKey);
      if (text) return restore(text);
    } catch {
      return null;
    }
    return example();
  });
  const [recoveryFailed, setRecoveryFailed] = useState(!initial);
  const [name, rename] = useState(initial?.name ?? "Order routing");
  const [nodes, setNodes, onNodesChange] = useNodesState<Tile>(
    initial?.nodes ?? example().nodes,
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState(
    initial?.edges ?? example().edges,
  );
  const [selected, select] = useState(
    nodes.find((n) => n.data.kind === "condition")?.id ?? nodes[0]?.id,
  );
  const current = nodes.find((n) => n.id === selected);
  const [sheet, setSheet] = useState<"nodes" | "inspector" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<PlaygroundResult>();
  const [dirty, setDirty] = useState(false);
  const palette = usePanel(),
    inspector = usePanel(),
    results = usePanel();
  const columns = useDefaultLayout({ id: "builder-columns-v1" });
  const rows = useDefaultLayout({ id: "builder-rows-v1" });
  const flow = useReactFlow<Tile>();
  function changed() {
    setDirty(true);
    setResult(undefined);
    setError("");
  }
  function choose(id: string) {
    select(id);
    if (compact) setSheet("inspector");
    else inspector.expand();
  }
  function add(kind: PlaygroundKind) {
    if (kind === "manual" && nodes.some((n) => n.data.kind === kind)) {
      toast.info("A workflow has one manual trigger.");
      return;
    }
    if (nodes.length >= 40) {
      toast.error("This workflow already has 40 nodes.");
      return;
    }
    const id = crypto.randomUUID();
    const anchor = current ?? nodes.at(-1);
    const x = anchor ? anchor.position.x + 254 : 0;
    let y = anchor?.position.y ?? 0;
    while (
      nodes.some(
        (n) =>
          Math.abs(n.position.x - x) < 210 && Math.abs(n.position.y - y) < 110,
      )
    )
      y += 128;
    setNodes((prev) => [...prev, tile(kind, id, x, y)]);
    choose(id);
    changed();
    requestAnimationFrame(() => void flow.fitView(fitOptions));
  }
  function save() {
    if (
      recoveryFailed &&
      !window.confirm(
        "The saved browser draft could not be opened. Overwrite it?",
      )
    )
      return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify(cleanDraft({ name, nodes, edges })),
      );
      setRecoveryFailed(false);
      setDirty(false);
      toast.success("Draft saved in this browser");
    } catch {
      toast.error("Browser storage unavailable. Draft not saved.");
    }
  }
  async function test() {
    results.expand();
    setResult(undefined);
    setError("");
    setBusy(true);
    try {
      const response = await testWorkflow(serialize({ name, nodes, edges }));
      if ("error" in response) setError(response.error);
      else setResult(response);
    } catch {
      setError("Could not reach the preview service.");
    } finally {
      setBusy(false);
    }
  }
  const left = (
    <Palette
      add={add}
      close={() => (compact ? setSheet(null) : palette.collapse())}
    />
  );
  const right = (
    <Inspector
      node={current}
      close={() => (compact ? setSheet(null) : inspector.collapse())}
      update={(data) => {
        setNodes((prev) =>
          prev.map((n) => (n.id === selected ? { ...n, data } : n)),
        );
        changed();
      }}
      remove={() => {
        setNodes((prev) => prev.filter((n) => n.id !== selected));
        setEdges((prev) =>
          prev.filter((e) => e.source !== selected && e.target !== selected),
        );
        select("");
        setSheet(null);
        changed();
      }}
    />
  );
  const center = (
    <ResizablePanelGroup
      id="builder-rows"
      orientation="vertical"
      defaultLayout={rows.defaultLayout}
      onLayoutChanged={rows.onLayoutChanged}
    >
      <ResizablePanel id="canvas" minSize="40%">
        <div inert={busy} className="h-full">
          <Canvas
            nodes={nodes.map((n) => ({ ...n, selected: n.id === selected }))}
            edges={edges}
            onNodesChange={(changes) => {
              if (
                changes.getByType("position").length ||
                changes.getByType("remove").length
              )
                changed();
              onNodesChange(changes);
            }}
            onEdgesChange={(changes) => {
              if (changes.getByType("remove").length) changed();
              onEdgesChange(changes);
            }}
            onNodeClick={(_, n) => choose(n.id)}
            onPaneClick={() => select("")}
            onEdgeClick={() => select("")}
            onConnect={({ source, target, sourceHandle }) => {
              if (
                source === target ||
                edges.some(
                  (e) =>
                    e.source === source &&
                    e.target === target &&
                    e.sourceHandle === sourceHandle,
                )
              )
                return;
              setEdges((prev) => [
                ...prev,
                wire(source, target, sourceHandle ?? "out"),
              ]);
              changed();
            }}
          />
        </div>
      </ResizablePanel>
      <ResizableHandle withHandle aria-label="Resize execution results" />
      <ResizablePanel
        id="results"
        {...results.props}
        minSize="18%"
        defaultSize="28%"
        maxSize="60%"
      >
        <Results
          result={result}
          error={error}
          busy={busy}
          close={results.collapse}
          nodes={nodes}
        />
      </ResizablePanel>
    </ResizablePanelGroup>
  );

  return (
    <main className={s.builder}>
      <header className={s.toolbar}>
        <Button variant="ghost" size="icon" asChild>
          <Link href="/" aria-label="Back home">
            <ArrowLeft className="size-5" />
          </Link>
        </Button>
        <label className={s.title}>
          <input
            aria-label="Workflow name"
            value={name}
            maxLength={120}
            placeholder="Untitled workflow"
            onChange={(e) => {
              rename(e.target.value);
              setDirty(true);
            }}
          />
          <Pencil size={14} />
        </label>
        <span className={s.draft}>
          {recoveryFailed
            ? "Recovery failed"
            : dirty
              ? "Unsaved changes"
              : "Local draft"}
        </span>
        <div className={s.controls}>
          {[
            {
              label: "Nodes",
              Icon: PanelLeft,
              pressed: compact ? sheet === "nodes" : palette.open,
              action: compact ? () => setSheet("nodes") : palette.toggle,
            },
            {
              label: "Execution results",
              Icon: PanelBottom,
              pressed: results.open,
              action: results.toggle,
            },
            {
              label: "Inspector",
              Icon: PanelRight,
              pressed: compact ? sheet === "inspector" : inspector.open,
              action: compact ? () => setSheet("inspector") : inspector.toggle,
            },
          ].map(({ label, Icon, pressed, action }) => (
            <Button
              key={label}
              size="icon-sm"
              variant={pressed ? "secondary" : "ghost"}
              aria-pressed={pressed}
              title={label}
              aria-label={label}
              onClick={action}
            >
              <Icon className="size-[18px]" />
            </Button>
          ))}
        </div>
        <ThemeToggle />
        <Button
          variant="outline"
          aria-label="Save local draft"
          title="Save in this browser"
          onClick={save}
        >
          <Save />
          <span>Save</span>
        </Button>
        <Button
          onClick={test}
          disabled={busy || !nodes.length}
          title="Run a temporary preview"
          aria-label="Test workflow"
        >
          <Play fill="currentColor" />
          <span>{busy ? "Testing…" : "Test workflow"}</span>
        </Button>
      </header>
      <div className={s.workspace}>
        {compact ? (
          <>
            {center}
            <Sheet
              open={!!sheet}
              onOpenChange={(open) => {
                if (!open) setSheet(null);
              }}
            >
              <SheetContent
                side={sheet === "nodes" ? "left" : "right"}
                showCloseButton={false}
                className="w-[min(90vw,340px)]"
              >
                <SheetTitle className="sr-only">
                  {sheet === "nodes" ? "Nodes" : "Inspector"}
                </SheetTitle>
                <SheetDescription className="sr-only">
                  Edit workflow nodes
                </SheetDescription>
                <div className="min-h-0 flex-1" inert={busy}>
                  {sheet === "nodes" ? left : right}
                </div>
              </SheetContent>
            </Sheet>
          </>
        ) : (
          <ResizablePanelGroup
            orientation="horizontal"
            id="builder-columns"
            defaultLayout={columns.defaultLayout}
            onLayoutChanged={columns.onLayoutChanged}
          >
            <ResizablePanel
              id="palette"
              {...palette.props}
              defaultSize={248}
              minSize={205}
              maxSize="32%"
              groupResizeBehavior="preserve-pixel-size"
            >
              <div className="h-full" inert={busy}>
                {left}
              </div>
            </ResizablePanel>
            <ResizableHandle withHandle aria-label="Resize node palette" />
            <ResizablePanel id="workspace" minSize={355}>
              {center}
            </ResizablePanel>
            <ResizableHandle withHandle aria-label="Resize inspector" />
            <ResizablePanel
              id="inspector"
              {...inspector.props}
              defaultSize={300}
              minSize={240}
              maxSize="40%"
              groupResizeBehavior="preserve-pixel-size"
            >
              <div className="h-full" inert={busy}>
                {right}
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        )}
      </div>
    </main>
  );
}
