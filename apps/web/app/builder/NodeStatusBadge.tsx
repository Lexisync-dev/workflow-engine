import { Ban, Check, Clock3, LoaderCircle, SkipForward, X } from "lucide-react";
import n from "./node.module.css";
import type { NodeStatus } from "./node-status";

const icons = {
  waiting: Clock3,
  pending: Clock3,
  running: LoaderCircle,
  succeeded: Check,
  failed: X,
  skipped: SkipForward,
  cancelled: Ban,
};
export function NodeStatusBadge({ status }: { status: NodeStatus }) {
  const Icon = icons[status];
  return (
    <span className={n.badge} data-state={status}>
      <Icon aria-hidden="true" size={14} strokeWidth={2.5} />
      <span>{status}</span>
    </span>
  );
}
