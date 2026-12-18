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
  useReactFlow,
  useViewport,
} from "@xyflow/react";
import { Maximize, Minus, Plus } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";
import s from "./builder.module.css";
import type { Tile } from "./graph";
import { Glyph } from "./Nodes";

function TileView({ data, selected }: NodeProps<Tile>) {
  const { kind, label } = data;
  const definition = definitions[kind];
  return (
    <div className={s.tile} data-active={selected}>
      {kind !== "manual" && (
        <Handle
          type="target"
          position={Position.Left}
          id="in"
          aria-label={`${label} input`}
        />
      )}
      <Glyph kind={kind} />
      <div>
        <strong>{label || "Untitled"}</strong>
        <small>{kind === "manual" ? "Trigger" : definition.name}</small>
      </div>
      {definition.ports.map((port, i) => (
        <Handle
          key={port}
          type="source"
          id={port}
          aria-label={`${label} ${port}`}
          position={Position.Right}
          style={{ top: kind === "condition" ? (i ? "75%" : "25%") : "50%" }}
        />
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
      <span>{Math.round(zoom * 100)}%</span>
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
  nodes = [],
  edges = [],
  ...props
}: ReactFlowProps<Tile>) {
  const { resolvedTheme } = useTheme();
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
      <ReactFlow<Tile>
        {...props}
        nodes={nodes}
        edges={edges.map((edge) => {
          const yes = edge.sourceHandle === "yes",
            no = edge.sourceHandle === "no";
          const color = edge.selected
            ? "#4285f4"
            : yes
              ? "#16a085"
              : no
                ? "#ea8655"
                : "#8296bc";
          return {
            ...edge,
            style: { stroke: color, strokeWidth: 2.2 },
            markerEnd: { type: MarkerType.ArrowClosed, color },
            label: yes ? "Yes" : no ? "No" : undefined,
            labelStyle: {
              fill: yes ? "#006b4f" : "#9a410c",
              fontSize: 13,
              fontWeight: 600,
            },
            labelBgStyle: { fill: yes ? "#d7f6e9" : "#ffecdd" },
            labelBgPadding: [7, 4] as [number, number],
            labelBgBorderRadius: 10,
          };
        })}
        nodeTypes={nodeTypes}
        minZoom={0.15}
        maxZoom={2}
        fitView
        fitViewOptions={fitOptions}
        deleteKeyCode={["Backspace", "Delete"]}
      >
        <Background
          gap={20}
          size={1.35}
          color={resolvedTheme === "dark" ? "#404856" : "#c5cfdf"}
        />
      </ReactFlow>
      <div className={s.count}>
        {nodes.length} {nodes.length === 1 ? "node" : "nodes"} · {edges.length}{" "}
        {edges.length === 1 ? "connection" : "connections"}
      </div>
      {!nodes.length && (
        <p className={s.blank}>Add a manual trigger from Nodes to start.</p>
      )}
      <Zoom />
    </div>
  );
}
