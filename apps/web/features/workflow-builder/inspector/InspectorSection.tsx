import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./inspector.module.css";

export function InspectorSection({
  icon: Icon,
  title,
  summary,
  expanded,
  children,
}: {
  icon: LucideIcon;
  title: string;
  summary?: string;
  expanded?: boolean;
  children: ReactNode;
}) {
  return (
    <details className={styles.section} open={expanded}>
      <summary>
        <Icon size={15} />
        <span>
          {title}
          {summary && <small>{summary}</small>}
        </span>
        <ChevronRight size={14} />
      </summary>
      <div className={styles.fields}>{children}</div>
    </details>
  );
}
