import { connectionIssue } from "@workflow/contracts";
import {
  definitions,
  inputPorts,
  isTrigger,
  outputPorts,
  portPosition,
} from "@workflow/node-definitions";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  toast,
} from "@workflow/ui";
import {
  Background,
  Handle,
  MarkerType,
  MiniMap,
  type NodeProps,
  Position,
  ReactFlow,
  type ReactFlowProps,
  SelectionMode,
  useNodeConnections,
  useReactFlow,
  useUpdateNodeInternals,
  useViewport,
  useViewportStore,
} from "@xyflow/react";
import {
  Check,
  ChevronDown,
  Focus,
  Maximize,
  Minus,
  Plus,
  TriangleAlert,
} from "lucide-react";
import {
  type CSSProperties,
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import s from "../builder.module.css";
import { DebugContext } from "../debugger/Breakpoints";
import type { Tile } from "../model/graph";
import {
  ActionContext,
  type NodeAction,
  NodeActions,
} from "../nodes/NodeActions";
import { Glyph } from "../nodes/NodeGlyph";
import { NodeStatusBadge } from "../nodes/NodeStatusBadge";
import n from "../nodes/node.module.css";
import type { NodeStatus } from "../nodes/node-status";
import { type CanvasValidation, handleIssue } from "../validation/validation";
import { AlignmentGuides } from "./AlignmentControls";
import { AnnotationsLayer, useFitCanvas } from "./AnnotationsLayer";
import { portHeight } from "./alignment";
import { useNavigation } from "./CanvasNavigator";
import { ConnectionPreview } from "./ConnectionPreview";
import { ExecutionEdge } from "./ExecutionEdge";

function InputCount() {
  const inputs = useNodeConnections({ handleType: "target" });
  return (
    <small>
      {inputs.length} {inputs.length === 1 ? "input" : "inputs"}
    </small>
  );
}

export function NodeCaption({ data }: { data: Tile["data"] }) {
  const { kind, label, config } = data;
  const name = definitions[kind].name;
  const hasField = kind === "math" || kind === "set" || kind === "condition";
  const title = label.trim() || name;
  return (
    <div className={n.caption}>
      <span>{isTrigger(kind) ? "Trigger" : name}</span>
      <strong>{title}</strong>
      {kind === "wait" && (
        <small>
          {config.mode === "until"
            ? config.until || "Choose time"
            : `${config.amount} ${config.unit}`}
        </small>
      )}
      {hasField && (
        <small>
          {config.valueMode === "expression" && <i title="Expression">ƒx</i>}
          {config.field || "Choose field"}
        </small>
      )}
      {kind === "splitOut" && (
        <small>
          {config.valueMode === "expression" ? "ƒx " : ""}
          {config.value || "Choose array"}
        </small>
      )}
      {inputPorts(kind).some((p) => p.multiple) && <InputCount />}
    </div>
  );
}

// Clamp the toolbar in screen coordinates, including at overview zoom.
function placeTools(element: EventTarget, canvas: HTMLDivElement) {
  if (!(element instanceof Element)) return;
  const node = element.closest<HTMLElement>(".react-flow__node");
  if (!node) return;
  const rect = node.getBoundingClientRect();
  const bounds = canvas.getBoundingClientRect();
  const center = rect.left + rect.width / 2;
  const margin = 90;
  const shift =
    Math.min(bounds.right - margin, Math.max(bounds.left + margin, center)) -
    center;
  node.style.setProperty("--tool-shift", `${shift}px`);
  node.toggleAttribute("data-tools-below", rect.top - bounds.top < 70);
}

const IssueContext = createContext<ReadonlyMap<string, string[]>>(new Map());
const StatusContext = createContext<ReadonlyMap<string, NodeStatus>>(new Map());

function TileView({ id, data, selected }: NodeProps<Tile>) {
  const issues = useContext(IssueContext).get(id);
  const status = useContext(StatusContext).get(id);
  const debug = useContext(DebugContext);
  const { kind, label } = data;
  const definition = definitions[kind];
  const inputs = inputPorts(kind);
  const outputs = outputPorts(kind, data.config);
  const handles = [...inputs, ...outputs].map((port) => port.id).join(",");
  const refresh = useUpdateNodeInternals();
  useEffect(() => {
    if (handles) refresh(id);
  }, [handles, id, refresh]);
  const overview = useViewportStore((state) => state.transform[2] < 0.6);
  return (
    <div
      className={n.tile}
      title={[
        label.trim() || definition.name,
        label.trim() && label !== definition.name ? definition.name : null,
        status,
        issues?.join(" "),
      ]
        .filter(Boolean)
        .join(" · ")}
      data-invalid={!!issues}
      data-status={status}
      data-paused={debug?.paused === id}
      data-kind={kind}
      data-named-inputs={inputs.length > 1}
      data-active={selected}
      data-overview={overview}
      style={
        {
          "--ink": definition.color,
          height: portHeight(Math.max(inputs.length, outputs.length)),
        } as CSSProperties
      }
    >
      {debug && kind !== "wait" && (
        <button
          type="button"
          className={`${n.stop} nodrag nopan`}
          aria-label={`Breakpoint on ${label || id}`}
          aria-pressed={debug.marks.includes(id)}
          title="Toggle breakpoint for the next debug run"
          onClick={(e) => {
            e.stopPropagation();
            debug.toggle(id);
          }}
        />
      )}
      <NodeActions
        id={id}
        label={label.trim() || definition.name}
        manual={isTrigger(kind)}
      />
      {inputs.map(({ id: port, label: portLabel }, i) => (
        <Handle
          key={`input-${port}`}
          type="target"
          position={Position.Left}
          id={port}
          title={portLabel}
          aria-label={`${label} ${port === "in" ? "input" : `${portLabel} input`}`}
          style={{ top: `${portPosition(i, inputs.length) * 100}%` }}
        >
          {inputs.length > 1 && (
            <span className={n.portLabel}>{portLabel}</span>
          )}
        </Handle>
      ))}
      {issues && (
        <span className={n.invalid}>
          <TriangleAlert size={14} />
          <span className="sr-only">{issues.join(" ")}</span>
        </span>
      )}
      {status && <NodeStatusBadge status={status} />}
      <Glyph kind={kind} />
      {debug?.pins?.has(id) && (
        <span className="absolute -bottom-3 left-3 rounded border bg-background px-1 text-xs">
          Pinned
        </span>
      )}
      <NodeCaption data={data} />
      {outputs.map(({ id: port, label: portLabel, color }, index) => (
        <Handle
          key={port}
          type="source"
          id={port}
          aria-label={`${label} ${portLabel}`}
          title={portLabel}
          position={Position.Right}
          style={
            {
              top: `${portPosition(index, outputs.length) * 100}%`,
              ...(color ? { "--tone": color } : {}),
            } as CSSProperties
          }
        >
          {outputs.length > 1 && (
            <span className={n.portLabel}>{portLabel}</span>
          )}
        </Handle>
      ))}
    </div>
  );
}
const edgeTypes = { execution: ExecutionEdge };
const nodeTypes = { workflow: TileView };
export const fitOptions = { padding: "9%" as const, maxZoom: 1.22 };
const minZoom = 0.02;
const maxZoom = 2;
function Zoom({ hasSelection }: { hasSelection: boolean }) {
  const fitCanvas = useFitCanvas();
  const { zoom } = useViewport();
  const flow = useReactFlow();
  return (
    <fieldset className={s.zoom} aria-label="Canvas zoom">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Zoom out"
        title="Zoom out"
        disabled={zoom <= minZoom}
        onClick={() => flow.zoomOut()}
      >
        <Minus />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className={s.scale}
            title="Zoom options"
            aria-label={`Zoom options, ${Math.round(zoom * 100)}%`}
          >
            {Math.round(zoom * 100)}% <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="top"
          align="start"
          className="min-w-40"
          aria-label="Zoom options"
        >
          {[25, 50, 75, 100, 150, 200].map((percent) => (
            <DropdownMenuItem
              key={percent}
              onSelect={() => void flow.zoomTo(percent / 100)}
            >
              {percent}%{percent === 100 ? " · Actual size" : ""}
              {Math.round(zoom * 100) === percent && (
                <Check className="ml-auto" />
              )}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={!hasSelection}
            onSelect={() =>
              void flow.fitView({
                ...fitOptions,
                nodes: flow.getNodes().filter((n) => n.selected),
              })
            }
          >
            <Focus />
            Focus selection
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={fitCanvas}>
            <Maximize />
            Fit workflow
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Zoom in"
        title="Zoom in"
        disabled={zoom >= maxZoom}
        onClick={() => flow.zoomIn()}
      >
        <Plus />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Fit workflow"
        title="Fit workflow"
        onClick={fitCanvas}
      >
        <Maximize />
      </Button>
    </fieldset>
  );
}
export function Canvas({
  validation,
  states,
  routes,
  restored,
  onAction,
  onInsert,
  executionLabel,
  nodes = [],
  edges = [],
  ...props
}: ReactFlowProps<Tile> & {
  validation: CanvasValidation;
  states: ReadonlyMap<string, NodeStatus>;
  executionLabel?: string;
  restored: boolean;
  routes: ReadonlyMap<string, NodeStatus>;
  onInsert: (id: string, x: number, y: number) => void;
  onAction: (id: string, action: NodeAction) => void;
}) {
  const fitCanvas = useFitCanvas();
  const portColors = new Map(
    nodes.map((n) => [
      n.id,
      new Map(
        outputPorts(n.data.kind, n.data.config).map((p) => [p.id, p.color]),
      ),
    ]),
  );
  const nav = useNavigation(nodes, edges);
  const selectedCount = nodes.filter((n) => n.selected).length;
  const clickProblem = useRef<string | undefined>(undefined);
  const [follow, setFollow] = useState(false);
  const active = [...states].find(
    ([, state]) => state === "running" || state === "waiting",
  )?.[0];
  const camera = useReactFlow();
  useEffect(() => {
    if (follow && active)
      void camera.fitView({
        nodes: [{ id: active }],
        maxZoom: 1,
        duration: 180,
      });
  }, [active, follow, camera]);
  const fitOnResize = useEffectEvent(fitCanvas);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => fitOnResize(), 120);
    });
    observer.observe(el);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, []);
  return (
    <div
      className={s.canvas}
      ref={container}
      data-restored={restored}
      onFocusCapture={(event) => placeTools(event.target, event.currentTarget)}
      onPointerOver={(event) => placeTools(event.target, event.currentTarget)}
    >
      <ActionContext.Provider value={onAction}>
        <IssueContext.Provider value={validation.byNode}>
          <StatusContext.Provider value={states}>
            <ReactFlow<Tile>
              onlyRenderVisibleElements={(nodes?.length ?? 0) > 24}
              {...props}
              connectionLineComponent={ConnectionPreview}
              isValidConnection={({
                source,
                target,
                sourceHandle,
                targetHandle,
              }) => {
                const message = connectionIssue(validation.graph, {
                  source,
                  target,
                  sourcePort: sourceHandle ?? "out",
                  ...(targetHandle && targetHandle !== "in"
                    ? { targetPort: targetHandle }
                    : {}),
                });
                clickProblem.current = message;
                return !message;
              }}
              onClickConnectStart={() => {
                clickProblem.current = undefined;
              }}
              onClickConnectEnd={() => {
                if (clickProblem.current) toast.error(clickProblem.current);
              }}
              onConnectEnd={(_, connection) => {
                const { fromHandle, toHandle } = connection;
                if (!fromHandle || !toHandle || connection.isValid) return;
                const message = handleIssue(
                  validation.graph,
                  fromHandle,
                  toHandle,
                );
                if (message) toast.error(message);
              }}
              selectionMode={SelectionMode.Partial}
              nodes={nav.visible}
              edges={edges.map((edge) => {
                const branch = edge.sourceHandle;
                const status = routes.get(edge.id);
                const muted = status === "skipped" || status === "cancelled";
                const routeColor =
                  status === "failed"
                    ? "var(--destructive)"
                    : status === "succeeded"
                      ? "var(--success)"
                      : status === "running" || status === "pending"
                        ? "var(--execution-active)"
                        : undefined;
                const color = validation.invalidEdges.has(edge.id)
                  ? "var(--destructive)"
                  : edge.selected
                    ? "var(--primary)"
                    : (routeColor ??
                      (muted
                        ? "var(--edge)"
                        : (portColors.get(edge.source)?.get(branch ?? "out") ??
                          "var(--edge)")));
                return {
                  ...edge,
                  type: "execution",
                  hidden:
                    nav.hidden.has(edge.source) || nav.hidden.has(edge.target),
                  data: { status, onInsert, square: nav.square },
                  style: {
                    stroke: color,
                    strokeWidth: edge.selected ? 3.5 : routeColor ? 2.8 : 2,
                    strokeDasharray: muted ? "5 6" : undefined,
                    opacity: muted && !edge.selected ? 0.45 : 1,
                  },
                  markerEnd: { type: MarkerType.ArrowClosed, color },
                };
              })}
              edgeTypes={edgeTypes}
              nodeTypes={nodeTypes}
              minZoom={minZoom}
              maxZoom={maxZoom}
              fitView
              fitViewOptions={fitOptions}
              deleteKeyCode={null}
            >
              <AnnotationsLayer hidden={nav.hidden} />
              {nav.mini && (
                <MiniMap
                  position="bottom-right"
                  pannable
                  zoomable
                  ariaLabel="Canvas minimap"
                  style={{ width: 162, height: 96, bottom: 48 }}
                />
              )}
              <Background gap={20} size={1.35} color="var(--border)" />
            </ReactFlow>
          </StatusContext.Provider>
        </IssueContext.Provider>
      </ActionContext.Provider>
      <AlignmentGuides />
      <div className={s.count} role="status">
        {nav.panel}
        {nav.hidden.size > 0 && <span>{nav.hidden.size} hidden · </span>}
        {states.size > 0 && (
          <button
            type="button"
            className="mr-2 border-r pr-2"
            aria-pressed={follow}
            onClick={() => setFollow(!follow)}
          >
            {follow ? "Following" : "Follow run"}
          </button>
        )}
        {selectedCount > 1
          ? `${selectedCount} selected`
          : (executionLabel ?? (
              <>
                {nodes.length} {nodes.length === 1 ? "node" : "nodes"} ·{" "}
                {edges.length}{" "}
                {edges.length === 1 ? "connection" : "connections"}
              </>
            ))}
      </div>
      {!nodes.length && (
        <p className={s.blank}>Add a trigger from Nodes to start.</p>
      )}
      <Zoom hasSelection={selectedCount > 0} />
    </div>
  );
}
