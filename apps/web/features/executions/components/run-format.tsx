import { StatusBadge } from "@workflow/ui";
import styles from "../history.module.css";

export const timestamp = (date: string) =>
  new Date(date).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
export function duration(start: string, end: string | null) {
  if (!end) return "In progress";
  const ms = Date.parse(end) - Date.parse(start);
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`;
}

export function Status({ status }: { status: string }) {
  return <StatusBadge className={styles.status} status={status} />;
}
