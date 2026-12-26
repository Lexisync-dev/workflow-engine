"use client";
import type {
  DispatchResponse,
  PlaygroundKind,
  PlaygroundVersion,
  SavedPlayground,
} from "@workflow/contracts";
import { definitions, isTrigger } from "@workflow/node-definitions";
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
import { ReactFlowProvider, useKeyPress, useReactFlow } from "@xyflow/react";
import {
  ArrowLeft,
  CloudUpload,
  FlaskConical,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Pencil,
  Save,
  Settings2,
} from "lucide-react";
import Link from "next/link";
import {
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { Commands } from "../../components/Commands";
import { ThemeToggle } from "../../components/ThemeToggle";
import { apiMessage } from "../../lib/api/query";
import { useApiMutation, useApiQuery } from "../../lib/api/useApi";
import { usePreferences } from "../../lib/preferences";
import { listCredentials } from "../credentials/actions";
import { useFitCanvas } from "./AnnotationsLayer";
import {
  cancelRun,
  debugWorkflow,
  executeWorkflow,
  listHttpTargets,
  publishWorkflow,
  retryDelivery,
  saveWorkflow,
  testWorkflow,
} from "./actions";
import { Breakpoints, DebugContext } from "./Breakpoints";
import s from "./builder.module.css";
import { createBuilderStore } from "./builder-store";
import { Canvas } from "./Canvas";
import type { MenuSubject, MenuTarget } from "./CanvasMenu";
import { diagnostics } from "./diagnostics";
import { EditorControls } from "./EditorControls";
import { testSnapshot } from "./expression-preview";
import { GraphValidation } from "./GraphValidation";
import {
  cleanDraft,
  draftKey,
  example,
  fromDraft,
  restore,
  selectedGroup,
  serialize,
  type Tile,
  tile,
  toDraft,
} from "./graph";
import { NodeEditor } from "./NodeEditor";
import { Inspector } from "./Nodes";
import { catalog } from "./node-catalog";
import { edgeStatuses, nodeStatuses } from "./node-status";
import { orderStarter } from "./order-starter";
import { Palette } from "./Palette";
import { PublishReview } from "./PublishReview";
import { availablePosition, palettePlacement } from "./palette-drop";
import { usePalettePreferences } from "./palette-preferences";
import { workflowKeys } from "./query-keys";
import { Results } from "./Results";
import { RunButton } from "./RunButton";
import { BuilderStoreContext, useBuilderStore } from "./useBuilderStore";
import { useDraftRecovery } from "./useDraftRecovery";
import { useRun } from "./useRun";
import { validateCanvas } from "./validation";
import { WorkflowMenu } from "./WorkflowMenu";

const multiSelectionKeys = ["Control", "Meta"];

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
type Source = { saved?: SavedPlayground; starter?: "new" | "order-starter" };
export function Builder(source: Source) {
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
      <Workspace
        key={source.saved?.id ?? source.starter ?? "local"}
        compact={compact}
        {...source}
      />
    </ReactFlowProvider>
  );
}
function Workspace({ compact, saved, starter }: { compact: boolean } & Source) {
  const [initial] = useState(() => {
    if (saved) return fromDraft(saved);
    if (starter === "order-starter") return orderStarter();
    if (starter === "new")
      return {
        name: "Untitled workflow",
        nodes: [tile("manual", "trigger", 0, 0)],
        edges: [],
      };
    try {
      const text = localStorage.getItem(draftKey);
      if (text) return restore(text);
    } catch {
      return null;
    }
    return example();
  });
  const [store] = useState(() =>
    createBuilderStore(
      initial ?? example(),
      "results",
      usePalettePreferences.getState().record,
    ),
  );
  return (
    <BuilderStoreContext.Provider value={store}>
      <Editor
        compact={compact}
        starter={starter}
        saved={saved}
        failed={!initial}
      />
    </BuilderStoreContext.Provider>
  );
}

function Editor({
  starter,
  compact,
  saved,
  failed,
}: { compact: boolean; failed: boolean } & Source) {
  const store = useContext(BuilderStoreContext);
  const bypass = useKeyPress("Alt", { preventDefault: false });
  const host = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [review, setReview] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  function showMenu(
    event: Pick<MouseEvent, "preventDefault" | "clientX" | "clientY">,
    target: MenuSubject,
  ) {
    event.preventDefault();
    setMenu({ ...target, x: event.clientX, y: event.clientY });
  }
  const [recoveryFailed, setRecoveryFailed] = useState(failed);
  const annotations = useBuilderStore((s) => s.annotations);
  const name = useBuilderStore((s) => s.name);
  const nodes = useBuilderStore((s) => s.nodes);
  const edges = useBuilderStore((s) => s.edges);
  const snapping = useBuilderStore((s) => s.snapping);
  const selected = useBuilderStore((s) => s.selected);
  const sheet = useBuilderStore((s) => s.sheet);
  const dirty = useBuilderStore((s) => s.dirty);
  const matchesCanvas = useBuilderStore((s) => s.matchesCanvas);
  const {
    select,
    setGuides,
    duplicate,
    finishEdit,
    setSheet,
    setView,
    rename,
    beginAutosave,
    markSaved,
    showExecution,
    setPreview,
    addNode,
    insertOnEdge,
    updateSelected,
    removeSelected,
    connect,
    onNodesChange,
    onEdgesChange,
  } = useBuilderStore((s) => s.actions);
  const group = selectedGroup({ nodes, edges });
  const current = nodes.find((n) => n.id === selected);
  const [pending, setPending] = useState<
    "save" | "publish" | "run" | "test" | "dispatch" | "cancel" | null
  >(null);
  const save = useApiMutation(saveWorkflow, [workflowKeys.list]);
  const publish = useApiMutation(publishWorkflow, [workflowKeys.list]);
  const execute = useApiMutation(executeWorkflow);
  const [commands, showCommands] = useState(false);
  const [debugging, debug] = useState(false);
  const [marks, mark] = useState<string[]>([]);
  const pins = useBuilderStore((s) => s.preview.pinned?.ports);
  const pausedRun = useApiMutation(debugWorkflow);
  const cancel = useApiMutation(cancelRun);
  const preview = useApiMutation(testWorkflow);
  const deliver = useApiMutation(retryDelivery);
  const busy = pending !== null;
  const [version, setVersion] = useState<PlaygroundVersion | undefined>(saved);
  const recovery = useDraftRecovery(starter ?? "local", version);
  const run = useRun(saved?.runId);
  const canvasResult =
    matchesCanvas && !run.error && pending !== "run" && pending !== "test"
      ? run.result
      : undefined;
  const states = nodeStatuses(nodes, edges, canvasResult);
  const [historyRevision, refreshHistory] = useState(0);
  const palette = usePanel(),
    inspector = usePanel(),
    results = usePanel();
  const columns = useDefaultLayout({ id: "builder-columns-v1" });
  const rows = useDefaultLayout({ id: "builder-rows-v1" });
  const flow = useReactFlow<Tile>();
  const fitCanvas = useFitCanvas();
  function clearInactiveRun() {
    if (!run.active && (run.runId || run.result || run.error)) run.track(null);
  }
  function choose(id: string) {
    select(id);
    openInspector();
  }
  function openInspector() {
    if (compact) setSheet("inspector");
    else inspector.expand();
  }
  function add(kind: PlaygroundKind, at?: Tile["position"]) {
    const trigger = nodes.find((n) => isTrigger(n.data.kind));
    if (isTrigger(kind) && trigger) {
      choose(trigger.id);
      if (kind !== trigger.data.kind)
        toast.info(
          "Change the trigger type in the inspector to keep your connections.",
        );
      else toast.info("A workflow has one trigger.");
      return;
    }
    if (nodes.length >= 40) {
      toast.error("This workflow already has 40 nodes.");
      return;
    }
    const id = crypto.randomUUID();
    const anchor = current ?? nodes.at(-1);
    const { x, y } = availablePosition(
      nodes,
      at ?? {
        x: anchor ? anchor.position.x + 254 : 0,
        y: anchor?.position.y ?? 0,
      },
    );
    addNode(tile(kind, id, x, y));
    openInspector();
    clearInactiveRun();
    if (!at) requestAnimationFrame(fitCanvas);
  }
  function localSave() {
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
        JSON.stringify(cleanDraft({ name, nodes, edges, annotations })),
      );
      setRecoveryFailed(false);
      if (!version) markSaved(name);
      toast.success("Draft saved in this browser");
    } catch {
      toast.error("Browser storage unavailable. Draft not saved.");
    }
  }
  const validation = useMemo(
    () => validateCanvas(nodes, edges),
    [nodes, edges],
  );
  const http = nodes.some((n) => n.data.kind === "httpRequest");
  const vault = useApiQuery(["credentials"], listCredentials, {
    enabled: http || nodes.some((n) => n.data.kind === "webhook"),
  });
  const targets = useApiQuery(["http-targets"], listHttpTargets, {
    enabled: http,
  });
  const warnings = useMemo(
    () => diagnostics(validation.graph, vault.data, targets.data?.targets),
    [validation, vault.data, targets.data],
  );

  const delay = usePreferences((s) => s.delay);
  const [automatic, enableAutomatic] = useState(
    () => !!saved && usePreferences.getState().automatic,
  );
  const [paused, pause] = useState(false);
  const [writing, write] = useState(false);
  const writingRef = useRef(false);
  const savedCurrent = !!version && !dirty && !writing;
  const canSave =
    !writing && !savedCurrent && !!name.trim() && validation.canSave;
  const webhook = nodes.find((n) => n.data.kind === "webhook");
  const failure = nodes.find((n) => n.data.kind === "errorTrigger");
  const settingsTrigger = failure ?? webhook;
  const canRun =
    !webhook &&
    !failure &&
    validation.valid &&
    savedCurrent &&
    version.published &&
    !run.active;
  const requiresRun =
    !!webhook || nodes.some((node) => node.data.kind === "httpRequest");
  const leaving = useRef(false);
  const automaticSave = useEffectEvent(
    async (draft: Parameters<typeof toDraft>[0]) => {
      if (
        !automatic ||
        !version ||
        !dirty ||
        !canSave ||
        busy ||
        run.active ||
        writingRef.current ||
        !store
      )
        return;
      const state = store.getState();
      if (
        !state.dirty ||
        state.nodes !== draft.nodes ||
        state.edges !== draft.edges ||
        state.name !== draft.name ||
        state.annotations !== draft.annotations
      )
        return;
      writingRef.current = true;
      write(true);
      const acknowledge = beginAutosave();
      try {
        const response = await save.mutateAsync([
          toDraft(state),
          { id: version.id, revision: version.revision },
        ]);
        recovery.clear();
        setVersion(response);
        acknowledge(response.name);
      } catch (error) {
        enableAutomatic(false);
        pause(true);
        toast.error(apiMessage(error, "Autosave could not be confirmed."), {
          description:
            "Your edits are still here. Use Save as new draft in the workflow menu to keep a separate copy.",
          duration: 10000,
        });
      } finally {
        writingRef.current = false;
        write(false);
      }
    },
  );
  useEffect(() => {
    if (
      !automatic ||
      !version ||
      !canSave ||
      !dirty ||
      busy ||
      run.active ||
      writing
    )
      return;
    const timer = window.setTimeout(
      () => void automaticSave({ name, nodes, edges, annotations }),
      delay,
    );
    return () => clearTimeout(timer);
  }, [
    automatic,
    delay,
    version,
    canSave,
    dirty,
    busy,
    run.active,
    writing,
    name,
    nodes,
    edges,
    annotations,
  ]);
  useEffect(() => {
    if (!writing && !dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (leaving.current) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [writing, dirty]);
  function mayLeave() {
    if (busy || writingRef.current) return false;
    if (!dirty) return true;
    if (!window.confirm("Discard unsaved changes?")) return false;
    leaving.current = true;
    window.setTimeout(() => {
      leaving.current = false;
    }, 500);
    recovery.clear();
    return true;
  }
  async function perform(
    action: NonNullable<typeof pending>,
    breakpoints?: string[],
    copy = false,
    policy?: { field?: string; equals?: string; onFailure?: boolean },
  ) {
    if (busy || writingRef.current || (action === "test" && requiresRun))
      return;
    if (
      (action === "test" || action === "publish" || action === "run") &&
      !validation.valid
    )
      return;
    if (
      action === "run" &&
      nodes.some((n) => n.data.kind === "httpRequest") &&
      !window.confirm(
        "This worker run can send real HTTP requests. Test fixtures and pins are ignored. Continue?",
      )
    )
      return;
    setPending(action);
    try {
      if (action === "save" || action === "publish") {
        let response: PlaygroundVersion;
        if (action === "publish") {
          if (!savedCurrent || version.published) return;
          response = await publish.mutateAsync([version.id, version.revision]);
        } else {
          if (!canSave) return;
          response = await save.mutateAsync([
            toDraft({ name, nodes, edges, annotations }),
            copy
              ? undefined
              : version && { id: version.id, revision: version.revision },
          ]);
        }
        recovery.clear();
        setVersion(response);
        markSaved(response.name);
        pause(false);
        if (copy) {
          enableAutomatic(false);
          run.track(null);
          refreshHistory((n) => n + 1);
        }
        window.history.replaceState(
          null,
          "",
          `/builder?workflow=${response.id}`,
        );
        toast.success(
          `${response.published ? "Published" : "Saved draft"} · v${response.versionNo}`,
        );
        return;
      }
      setView("results");
      results.expand();
      if (action === "cancel") {
        if (!version || !run.activeRunId) return;
        try {
          await cancel.mutateAsync([version.id, run.activeRunId]);
          toast.success("Run cancelled");
        } finally {
          // The worker may have completed first. Reconcile with persisted state.
          run.refresh();
          refreshHistory((n) => n + 1);
        }
        return;
      }
      if (action === "test") {
        showExecution();
        run.track(null);
        const graph = serialize({ name, nodes, edges });
        const result = await preview.mutateAsync([graph]);
        run.setResult(result);
        setPreview({ source: "test", test: testSnapshot(graph, result) });
        return;
      }
      let response: DispatchResponse;
      if (action === "dispatch") {
        if (!run.runId) return;
        response = await deliver.mutateAsync([run.runId]);
      } else {
        if (!canRun) return;
        response = breakpoints
          ? await pausedRun.mutateAsync([
              version.versionId,
              breakpoints,
              policy,
            ])
          : await execute.mutateAsync([version.versionId]);
      }
      if (action === "run") showExecution();
      run.track(response.runId, !response.dispatched);
      refreshHistory((n) => n + 1);
    } catch (error) {
      if (action === "test")
        run.setError(apiMessage(error, "Could not test the workflow."));
      else
        toast.error(
          apiMessage(
            error,
            "Could not confirm the request. Reopen the workflow to check its status.",
          ),
        );
    } finally {
      setPending(null);
    }
  }
  const paletteSearch = useRef<HTMLInputElement>(null);
  const left = (
    <Palette
      search={paletteSearch}
      drag={{
        host,
        graph: { nodes, edges },
        setDragging,
        setGuides,
        placement: (kind, point, alt) =>
          palettePlacement(
            nodes,
            kind,
            flow.screenToFlowPosition(point),
            snapping && !alt ? flow.getZoom() : 0,
          ),
        drop: (kind, point, plan) => {
          if (plan.type === "canvas") {
            add(kind, point);
            return;
          }
          if (plan.type === "choose") {
            setSheet(null);
            setMenu({ type: "edge", id: plan.edgeId, kind, ...point });
            return;
          }
          if (!insertOnEdge(plan.edgeId, kind, plan.port)) {
            toast.error(
              "Could not split this connection. Check the graph structure.",
            );
            return;
          }
          openInspector();
          clearInactiveRun();
          requestAnimationFrame(fitCanvas);
        },
      }}
      add={add}
      close={() => (compact ? setSheet(null) : palette.collapse())}
    />
  );
  function expandNode(id: string) {
    select(id);
    setSheet(null);
    setExpanded(true);
  }
  const right = (
    <Inspector
      graph={{ nodes, edges }}
      version={version}
      savedCurrent={savedCurrent}
      onUseSample={(sample) => {
        setPreview({ source: "sample", sample });
        toast.success("Webhook sample ready for expression previews.");
      }}
      node={current}
      expand={current && !expanded ? () => expandNode(current.id) : undefined}
      selection={{
        count: group.nodes.length,
        connections: group.edges.length,
        hasTrigger: group.nodes.some((n) => isTrigger(n.data.kind)),
      }}
      issues={validation.byNode.get(selected)}
      close={() =>
        expanded
          ? setExpanded(false)
          : compact
            ? setSheet(null)
            : inspector.collapse()
      }
      update={(data) => {
        updateSelected(data);
        clearInactiveRun();
      }}
      remove={() => {
        setExpanded(false);
        removeSelected();
        clearInactiveRun();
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
        <div
          data-canvas-host=""
          ref={host}
          inert={busy}
          className={s.canvasHost}
          data-dragging={dragging}
        >
          <EditorControls
            menu={menu}
            closeMenu={() => setMenu(null)}
            add={add}
            inspect={openInspector}
            disabled={busy || !!sheet || dragging || expanded}
            canSave={canSave}
            save={() => void perform("save")}
            afterEdit={(fit) => {
              if (!store?.getState().matchesCanvas) clearInactiveRun();
              if (fit) requestAnimationFrame(fitCanvas);
            }}
          />
          <GraphValidation
            warnings={warnings}
            validation={validation}
            nodes={nodes}
            focus={(node) => {
              choose(node.id);
              void flow.fitView({ nodes: [node], minZoom: 0.85, maxZoom: 1.1 });
            }}
          />
          <DebugContext.Provider
            value={{
              marks,
              pins,
              paused: canvasResult?.wait?.breakpoint
                ? canvasResult.wait.nodeKey
                : undefined,
              toggle: (id) =>
                mark((old) =>
                  old.includes(id) ? old.filter((k) => k !== id) : [...old, id],
                ),
            }}
          >
            <Canvas
              validation={validation}
              states={states}
              routes={edgeStatuses(edges, states, canvasResult)}
              restored={
                !!saved?.runId && run.runId === saved.runId && !run.active
              }
              onAction={(id, action) => {
                const node = nodes.find((n) => n.id === id);
                if (!node) return;
                if (action === "edit") expandNode(id);
                else if (action === "duplicate") {
                  if (!duplicate(id))
                    return toast.error("This builder supports up to 40 nodes.");
                  clearInactiveRun();
                  requestAnimationFrame(fitCanvas);
                } else if (action === "focus") {
                  select(id);
                  void flow.fitView({
                    nodes: [node],
                    minZoom: 1,
                    maxZoom: 1.22,
                  });
                } else {
                  select(id);
                  removeSelected();
                  clearInactiveRun();
                }
              }}
              executionLabel={
                canvasResult
                  ? `${run.runId ? `Run ${run.runId.slice(0, 8)}` : "Preview"} · ${canvasResult.status}`
                  : undefined
              }
              nodes={nodes}
              multiSelectionKeyCode={multiSelectionKeys}
              selectionKeyCode="Shift"
              edges={edges}
              onNodesChange={(changes) => {
                if (changes.getByType("remove").length) clearInactiveRun();
                onNodesChange(changes, bypass ? 0 : flow.getZoom());
              }}
              onEdgesChange={(changes) => {
                if (changes.getByType("remove").length) clearInactiveRun();
                onEdgesChange(changes);
              }}
              onNodeContextMenu={(event, node) => {
                if (!node.selected) select(node.id);
                showMenu(event, { type: "nodes" });
              }}
              onSelectionContextMenu={(event) =>
                showMenu(event, { type: "nodes" })
              }
              onPaneContextMenu={(event) => showMenu(event, { type: "canvas" })}
              onEdgeContextMenu={(event, edge) =>
                showMenu(event, { type: "edge", id: edge.id })
              }
              onInsert={(id, x, y) => setMenu({ type: "edge", id, x, y })}
              zoomOnDoubleClick={false}
              onNodeDoubleClick={(_, node) => expandNode(node.id)}
              onNodeClick={(event, n) => {
                if (event.metaKey || event.ctrlKey) return;
                // A drawer on the first tap intercepts the second click.
                if (compact) expandNode(n.id);
                else choose(n.id);
              }}
              onPaneClick={() => select("")}
              onEdgeClick={(event) => {
                if (!event.metaKey && !event.ctrlKey) select("");
              }}
              onConnect={({ source, target, sourceHandle, targetHandle }) => {
                if (
                  connect(
                    source,
                    target,
                    sourceHandle ?? "out",
                    targetHandle ?? "in",
                  )
                )
                  clearInactiveRun();
              }}
            />
          </DebugContext.Provider>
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
          key={historyRevision}
          workflowId={version?.id}
          panelOpen={results.open}
          onHistoryDispatch={(id, versionNo, uncertain) => {
            if (
              !savedCurrent ||
              version.versionNo !== versionNo ||
              run.active ||
              busy
            )
              return;
            showExecution();
            run.track(id, uncertain);
          }}
          onFirstHistoryOpen={() => {
            const panel = results.props.panelRef.current;
            if (panel && panel.getSize().asPercentage < 42) panel.resize("50%");
          }}
          result={run.result}
          error={run.error}
          busy={
            pending === "test" || pending === "run" || pending === "dispatch"
          }
          runId={run.runId}
          retry={run.uncertain ? () => perform("dispatch") : undefined}
          refresh={run.refresh}
          close={results.collapse}
        />
      </ResizablePanel>
    </ResizablePanelGroup>
  );

  return (
    <main className={s.builder} onBlurCapture={finishEdit}>
      <header className={s.toolbar}>
        <Button variant="ghost" size="icon" asChild>
          <Link
            href="/"
            aria-label="Back home"
            onClick={(e) => {
              if (!mayLeave()) e.preventDefault();
            }}
          >
            <ArrowLeft className="size-5" />
          </Link>
        </Button>
        {debugging && canRun && (
          <Breakpoints
            initial={marks}
            close={() => debug(false)}
            start={(ids, policy) => {
              debug(false);
              mark(ids);
              void perform("run", ids, false, policy);
            }}
          />
        )}
        <Commands
          builder={{ open: commands, toggle: showCommands }}
          disabled={
            busy || writing || expanded || !!sheet || dragging || !!menu
          }
          leave={mayLeave}
          groups={
            commands
              ? [
                  {
                    title: "Builder",
                    items: [
                      ...(canSave
                        ? [
                            {
                              id: "save",
                              label: "Save workflow",
                              run: () => void perform("save"),
                            },
                          ]
                        : []),
                      ...(canRun
                        ? [
                            {
                              id: "debug",
                              label: "Run with breakpoints",
                              run: () => debug(true),
                            },
                          ]
                        : []),
                      ...(
                        [
                          "results",
                          "history",
                          "logs",
                          "traces",
                          "metrics",
                        ] as const
                      ).map((view) => ({
                        id: view,
                        label: `Show ${view}`,
                        run: () => {
                          setView(view);
                          results.expand();
                        },
                      })),
                      ...(version
                        ? [
                            {
                              id: "versions",
                              label: "Version history",
                              run: () => {
                                if (mayLeave())
                                  window.location.assign(
                                    `/versions?workflow=${version.id}`,
                                  );
                              },
                            },
                          ]
                        : []),
                    ],
                  },
                  {
                    title: "Find node",
                    items: nodes.map((node) => ({
                      id: node.id,
                      label: node.data.label || node.id,
                      hint: definitions[node.data.kind].name,
                      run: () => {
                        choose(node.id);
                        void flow.fitView({
                          nodes: [node],
                          minZoom: 0.85,
                          maxZoom: 1.1,
                        });
                      },
                    })),
                  },
                  {
                    title: "Add node",
                    items: catalog.flatMap((group) =>
                      group.kinds.map((kind) => ({
                        id: kind,
                        label: definitions[kind].name,
                        hint: group.title,
                        run: () => add(kind),
                      })),
                    ),
                  },
                ]
              : []
          }
        />
        <WorkflowMenu
          commands={() => showCommands(true)}
          autosave={
            version
              ? {
                  enabled: automatic,
                  toggle: (on) => {
                    pause(false);
                    enableAutomatic(on);
                  },
                  canCopy: canSave && !run.active,
                  copy: () => void perform("save", undefined, true),
                }
              : undefined
          }
          debug={canRun ? () => debug(true) : undefined}
          disabled={busy || writing}
          recovery={recovery}
          localSave={localSave}
          open={(id) => {
            if (mayLeave())
              window.location.assign(
                id ? `/builder?workflow=${encodeURIComponent(id)}` : "/builder",
              );
          }}
        />
        <div className={s.identity}>
          <label className={s.title}>
            <input
              aria-label="Workflow name"
              disabled={busy}
              value={name}
              maxLength={120}
              placeholder="Untitled workflow"
              onChange={(e) => {
                rename(e.target.value);
                clearInactiveRun();
              }}
            />
            <Pencil size={14} />
          </label>
          <span
            className={s.draft}
            data-dirty={dirty}
            data-published={savedCurrent && version.published}
            aria-live="polite"
          >
            {writing
              ? "Saving…"
              : paused && dirty
                ? "Autosave paused"
                : dirty
                  ? automatic
                    ? "Pending autosave"
                    : "Unsaved changes"
                  : version
                    ? `v${version.versionNo} · ${version.published ? "Published" : "Draft"}`
                    : recoveryFailed
                      ? "Recovery failed"
                      : "Local draft"}
          </span>
        </div>
        <fieldset className={s.controls} aria-label="Builder panels">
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
        </fieldset>
        <ThemeToggle />
        <div className={s.actions}>
          <Button
            variant="ghost"
            title={
              requiresRun
                ? webhook
                  ? "Listen for a test event in the trigger inspector."
                  : "Publish and run to send HTTP requests."
                : (validation.issues[0]?.message ??
                  "Temporary test without a worker")
            }
            aria-label="Test workflow"
            disabled={
              writing || requiresRun || busy || !validation.valid || run.active
            }
            onClick={() => perform("test")}
          >
            <FlaskConical />
            <span>Test</span>
          </Button>
          <Button
            variant="outline"
            aria-label="Save workflow"
            title="Save workflow to the server"
            disabled={busy || !canSave}
            onClick={() => perform("save")}
          >
            <Save />
            <span>{pending === "save" ? "Saving…" : "Save"}</span>
          </Button>
          <Button
            variant="secondary"
            aria-label="Publish workflow"
            title={
              validation.issues[0]?.message ??
              (savedCurrent
                ? "Publish saved version"
                : "Save changes before publishing")
            }
            disabled={
              busy || !validation.valid || !savedCurrent || version.published
            }
            onClick={() => setReview(true)}
          >
            <CloudUpload />
            <span>{pending === "publish" ? "Publishing…" : "Publish"}</span>
          </Button>
          {settingsTrigger && !run.activeRunId ? (
            <Button
              title={failure ? "Error trigger settings" : "Webhook settings"}
              aria-label={
                failure ? "Error trigger settings" : "Webhook settings"
              }
              onClick={() => choose(settingsTrigger.id)}
            >
              <Settings2 />
              <span>Settings</span>
            </Button>
          ) : (
            <RunButton
              canRun={canRun}
              busy={busy}
              starting={pending === "run"}
              cancelling={pending === "cancel"}
              activeRunId={run.activeRunId}
              start={() => perform("run")}
              cancel={() => perform("cancel")}
            />
          )}
        </div>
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
                onOpenAutoFocus={(event) => {
                  if (
                    sheet === "inspector" &&
                    event.target instanceof HTMLElement
                  ) {
                    event.preventDefault();
                    event.target.focus();
                    return;
                  }
                  if (
                    paletteSearch.current &&
                    window.matchMedia("(pointer: fine)").matches
                  ) {
                    event.preventDefault();
                    paletteSearch.current.focus();
                  }
                }}
                onEscapeKeyDown={(event) => {
                  // Let the search input clear before dismissing the drawer.
                  if (
                    paletteSearch.current?.value &&
                    event.target === paletteSearch.current
                  )
                    event.preventDefault();
                }}
                showCloseButton={false}
                className={`w-[min(90vw,340px)] ${dragging ? s.dragSheet : ""}`}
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
                {!expanded && right}
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        )}
      </div>
      {review && version && (
        <PublishReview
          warnings={warnings}
          version={version}
          draft={toDraft({ name, nodes, edges, annotations })}
          close={() => setReview(false)}
          publish={() => {
            setReview(false);
            void perform("publish");
          }}
        />
      )}
      {expanded && current && (
        <NodeEditor
          node={current}
          compact={compact}
          close={() => setExpanded(false)}
        >
          {right}
        </NodeEditor>
      )}
    </main>
  );
}
