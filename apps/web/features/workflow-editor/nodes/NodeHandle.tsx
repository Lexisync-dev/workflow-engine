import { Handle, Position } from "@xyflow/react";
import styles from "../playground.module.css";
import { ports, type Tile } from "../utils/graph";

export function NodeHandle({
  kind,
  vertical,
  label,
}: Pick<Tile["data"], "kind" | "vertical" | "label">) {
  return (
    <>
      {" "}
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
    </>
  );
}
