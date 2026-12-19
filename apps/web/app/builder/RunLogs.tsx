import s from "./history.module.css";
import type { LogPage } from "./run-logs";

export function LogEntries({ page }: { page: LogPage }) {
  return (
    <>
      <p className={s.meta}>
        {page.fallback
          ? page.fallback === "empty"
            ? "No logs found. Showing saved run events."
            : "Logs unavailable. Showing saved run events."
          : "API and worker logs"}
        {" · "}
        {page.limited ? "Latest 200" : page.entries.length}{" "}
        {page.entries.length === 1 ? "entry" : "entries"} · UTC
      </p>
      <ol className="mt-2 divide-y text-xs">
        {page.entries.map((entry) => (
          <li
            key={entry.key}
            className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2"
          >
            <time
              className="font-mono text-muted-foreground"
              dateTime={entry.time}
              title={entry.time}
            >
              {new Date(entry.time).toISOString().slice(11, 23)}
            </time>
            <strong className={s.level} data-level={entry.level}>
              {entry.level}
            </strong>
            <span className="font-medium">{entry.event}</span>
            {entry.node && <span>{entry.node}</span>}
            {entry.attempt !== undefined && (
              <span>Attempt {entry.attempt}</span>
            )}
            {entry.status && <span>{entry.status}</span>}
            {entry.durationMs !== undefined && (
              <span>{entry.durationMs} ms</span>
            )}
            <span className="ml-auto text-muted-foreground">
              {entry.source}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}
