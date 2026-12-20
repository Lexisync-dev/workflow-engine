import { BaseEdge, type EdgeProps, getBezierPath } from "@xyflow/react";
import s from "./node.module.css";

export function ExecutionEdge(props: EdgeProps) {
  const [path] = getBezierPath(props);
  const status = props.data?.status;
  return (
    <>
      <BaseEdge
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
    </>
  );
}
