import { Handle, type NodeProps, Position } from "@xyflow/react";
import { CheckCircle2 } from "lucide-react";
import { catalog, detail, ports, type Tile } from "./graph";
import styles from "./playground.module.css";

export function StepTile({ data }: NodeProps<Tile>) {
  const { kind, label, vertical, status, active } = data;
  const { icon: Icon, color } = catalog[kind];
  return (
    <div className={styles.tile} data-status={status} data-active={active}>
      {kind !== "manual" && (
        <Handle
          type="target"
          id="in"
          aria-label={`${label} input`}
          position={vertical ? Position.Top : Position.Left}
        />
      )}
      <div className={styles.glyph} style={{ background: `${color}16`, color }}>
        <Icon size={20} />
      </div>
      <div className={styles.content}>
        <strong>{label}</strong>
        <small>{detail(data)}</small>
      </div>
      {status === "succeeded" && (
        <CheckCircle2 className={styles.check} size={18} />
      )}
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
    </div>
  );
}
