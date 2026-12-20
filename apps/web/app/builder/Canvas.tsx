import { definitions } from "@workflow/node-definitions";
import { Button } from "@workflow/ui";
import {
  Background,
  Handle,
  MarkerType,
  type NodeProps,
  Position,
  ReactFlow,
  type ReactFlowProps,
  useNodeConnections,
  useReactFlow,
  useViewport,
  useViewportStore,
} from "@xyflow/react";
import { Maximize, Minus, Plus } from "lucide-react";
import {
  type CSSProperties,
  createContext,
  useContext,
  useEffect,
  useRef,
} from "react";
import s from "./builder.module.css";
import type { Tile } from "./graph";
import { Glyph } from "./NodeGlyph";
import { NodeStatusBadge } from "./NodeStatusBadge";
import n from "./node.module.css";
import type { NodeStatus } from "./node-status";

function MergeCount() {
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
      <span>{kind === "manual" ? "Trigger" : name}</span>
      <strong>{title}</strong>
      {hasField && (
        <small>
          {config.valueMode === "expression" && <i title="Expression">ƒx</i>}
          {config.field || "Choose field"}
        </small>
      )}
      {kind === "merge" && <MergeCount />}
    </div>
  );
}

const StatusContext = createContext<ReadonlyMap<string, NodeStatus>>(new Map());

function TileView({ id, data, selected }: NodeProps<Tile>) {
  const status = useContext(StatusContext).get(id);
  const { kind, label } = data;
  const definition = definitions[kind];
  const overview = useViewportStore((state) => state.transform[2] < 0.6);
  return (
    <div
      className={n.tile}
      title={[
        label.trim() || definition.name,
        label.trim() && label !== definition.name ? definition.name : null,
        status,
      ]
        .filter(Boolean)
        .join(" · ")}
      data-status={status}
      data-kind={kind}
      data-active={selected}
      data-overview={overview}
      style={{ "--ink": definition.color } as CSSProperties}
    >
      {kind !== "manual" && (
        <Handle
          type="target"
          position={Position.Left}
          id="in"
          aria-label={`${label} input`}
        />
      )}
      {status && <NodeStatusBadge status={status} />}
      <Glyph kind={kind} />
      <NodeCaption data={data} />
      {definition.ports.map((port) => (
        <Handle
          key={port}
          type="source"
          id={port}
          aria-label={`${label} ${port}`}
          position={Position.Right}
          style={{
            top: port === "yes" ? "25%" : port === "no" ? "75%" : "50%",
          }}
        >
          {kind === "condition" && (
            <span className={n.portLabel}>{port === "yes" ? "Yes" : "No"}</span>
          )}
        </Handle>
      ))}
    </div>
  );
}
const nodeTypes = { workflow: TileView };
export const fitOptions = { padding: "9%" as const, maxZoom: 1.22 };
function Zoom() {
  const { zoom } = useViewport();
  const flow = useReactFlow();
  return (
    <div className={s.zoom}>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Zoom out"
        onClick={() => flow.zoomOut()}
      >
        <Minus />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        title="Actual size"
        aria-label="Zoom to actual size"
        onClick={() => {
          const selected = flow.getNodes().filter((node) => node.selected);
          if (selected.length)
            void flow.fitView({ nodes: selected, minZoom: 1, maxZoom: 1 });
          else void flow.zoomTo(1);
        }}
      >
        {Math.round(zoom * 100)}%
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Zoom in"
        onClick={() => flow.zoomIn()}
      >
        <Plus />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Fit workflow"
        onClick={() => flow.fitView(fitOptions)}
      >
        <Maximize />
      </Button>
    </div>
  );
}
export function Canvas({
  states,
  executionLabel,
  nodes = [],
  edges = [],
  ...props
}: ReactFlowProps<Tile> & {
  states: ReadonlyMap<string, NodeStatus>;
  executionLabel?: string;
}) {
  const flow = useReactFlow();
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void flow.fitView(fitOptions), 120);
    });
    observer.observe(el);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [flow]);
  return (
    <div className={s.canvas} ref={container}>
      <StatusContext.Provider value={states}>
        <ReactFlow<Tile>
          {...props}
          nodes={nodes}
          edges={edges.map((edge) => {
            const branch = edge.sourceHandle;
            const color = edge.selected
              ? "var(--primary)"
              : branch === "yes"
                ? "var(--success)"
                : branch === "no"
                  ? "var(--warning)"
                  : "var(--edge)";
            return {
              ...edge,
              style: { stroke: color, strokeWidth: edge.selected ? 3.5 : 2.2 },
              markerEnd: { type: MarkerType.ArrowClosed, color },
            };
          })}
          nodeTypes={nodeTypes}
          minZoom={0.15}
          maxZoom={2}
          fitView
          fitViewOptions={fitOptions}
          deleteKeyCode={["Backspace", "Delete"]}
        >
          <Background gap={20} size={1.35} color="var(--border)" />
        </ReactFlow>
      </StatusContext.Provider>
      <div className={s.count} role="status">
        {executionLabel ?? (
          <>
            {nodes.length} {nodes.length === 1 ? "node" : "nodes"} ·{" "}
            {edges.length} {edges.length === 1 ? "connection" : "connections"}
          </>
        )}
      </div>
      {!nodes.length && (
        <p className={s.blank}>Add a manual trigger from Nodes to start.</p>
      )}
      <Zoom />
    </div>
  );
}
