import {
  type ConnectionLineComponentProps,
  getBezierPath,
} from "@xyflow/react";
import styles from "./connection.module.css";

export function ConnectionPreview({
  fromX,
  fromY,
  fromPosition,
  toX,
  toY,
  toPosition,
  connectionStatus,
}: ConnectionLineComponentProps) {
  const [path] = getBezierPath({
    sourceX: fromX,
    sourceY: fromY,
    sourcePosition: fromPosition,
    targetX: toX,
    targetY: toY,
    targetPosition: toPosition,
  });
  return (
    <g
      className={styles.preview}
      data-validity={connectionStatus ?? "pending"}
      pointerEvents="none"
    >
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={toX}
        cy={toY}
        r={5}
        stroke="currentColor"
        strokeWidth={2}
        fill="var(--card)"
      />
    </g>
  );
}
