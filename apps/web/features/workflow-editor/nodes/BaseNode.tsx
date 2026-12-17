import { Handle, type NodeProps, Position } from "@xyflow/react";
import { CheckCircle2 } from "lucide-react";
import styles from "../playground.module.css";
import { catalog, detail, type Tile } from "../utils/graph";
import { NodeHandle } from "./NodeHandle";

export function BaseNode({ data }: NodeProps<Tile>) {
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
      <NodeHandle {...{ kind, vertical, label }} />
    </div>
  );
}
