import {
  BaseEdge,
  type EdgeProps,
  getBezierPath,
  getSmoothStepPath,
  useViewportStore,
} from "@xyflow/react";
import { Plus } from "lucide-react";
import s from "../nodes/node.module.css";

export function ExecutionEdge(props: EdgeProps) {
  const [path, x, y] = props.data?.square
    ? getSmoothStepPath(props)
    : getBezierPath(props);
  const zoom = useViewportStore((s) => s.transform[2]);
  const insert = props.data?.onInsert;
  const status = props.data?.status;
  return (
    <>
      <BaseEdge
        className={s.wire}
        path={path}
        markerEnd={props.markerEnd}
        style={props.style}
        interactionWidth={props.interactionWidth}
      />
      {(status === "pending" ||
        status === "running" ||
        status === "succeeded" ||
        status === "failed") && (
        <path
          className={s.signal}
          data-route={status}
          d={path}
          pathLength={100}
          fill="none"
          pointerEvents="none"
        />
      )}
      <path
        d={path}
        data-drop-edge={props.id}
        fill="none"
        stroke="transparent"
        strokeWidth={20}
        vectorEffect="non-scaling-stroke"
      />
      {typeof insert === "function" && (
        <foreignObject
          x={-13}
          y={-13}
          width={26}
          height={26}
          transform={`translate(${x} ${y}) scale(${1 / zoom})`}
          className={s.insert}
        >
          <button
            className="nodrag nopan"
            type="button"
            aria-label="Insert node on connection"
            title="Insert node"
            onKeyDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              const rect = event.currentTarget.getBoundingClientRect();
              insert(props.id, rect.left + rect.width / 2, rect.bottom);
            }}
          >
            <Plus size={15} />
          </button>
        </foreignObject>
      )}
    </>
  );
}
