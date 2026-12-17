import type { ApiError, PlaygroundEntry } from "@workflow/contracts";
import Link from "next/link";
import styles from "./saved.module.css";
export function SavedWorkflows({
  entries,
}: {
  entries: PlaygroundEntry[] | ApiError;
}) {
  return (
    <main className={styles.library}>
      <header>
        <h1>Workflows</h1>
        <Link href="/playground">Open playground</Link>
      </header>
      {"error" in entries ? (
        <p role="alert">{entries.error}</p>
      ) : entries.length === 0 ? (
        <p>Save a workflow in the playground to see it here.</p>
      ) : (
        <ul>
          {entries.map(({ id, name }) => (
            <li key={id}>
              <Link href={`/workflows/${id}`}>{name}</Link>
              <Link
                href={`/workflows/${id}/executions`}
                aria-label={`Execution history for ${name}`}
              >
                History
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
