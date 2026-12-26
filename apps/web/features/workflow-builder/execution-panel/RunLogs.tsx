import { Button, Input, NativeSelect, NativeSelectOption } from "@workflow/ui";
import { Search, X } from "lucide-react";
import { useState } from "react";
import type { LogPage } from "../../../lib/executions/run-logs";
import s from "./logs.module.css";

export function filterLogs(
  entries: LogPage["entries"],
  query: string,
  level: string,
) {
  const term = query.trim().toLowerCase();
  return entries.filter(
    (entry) =>
      (!level || entry.level === level) &&
      (!term ||
        [entry.event, entry.source, entry.node, entry.status, entry.level].some(
          (value) => value?.toLowerCase().includes(term),
        )),
  );
}

export function LogEntries({ page }: { page: LogPage }) {
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");
  const entries = filterLogs(page.entries, query, level);
  return (
    <>
      <div className={s.tools}>
        <div className={s.search}>
          <Search size={14} />
          <Input
            aria-label="Search logs"
            placeholder="Search events, nodes or sources"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setQuery("");
            }}
          />
          {query && (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Clear log search"
              onClick={() => setQuery("")}
            >
              <X />
            </Button>
          )}
        </div>
        <NativeSelect
          aria-label="Log level"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
        >
          <NativeSelectOption value="">All levels</NativeSelectOption>
          {["error", "warn", "info", "debug"].map((value) => (
            <NativeSelectOption key={value} value={value}>
              {value.toUpperCase()}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <div className={s.meta}>
        <span>
          {page.fallback
            ? page.fallback === "empty"
              ? "No logs found. Showing saved run events."
              : "Logs unavailable. Showing saved run events."
            : "API and worker logs"}
        </span>
        <span role="status">
          {level || query.trim() ? `${entries.length} of ` : ""}
          {page.limited ? "latest 200" : page.entries.length}{" "}
          {page.entries.length === 1 ? "entry" : "entries"} · UTC
        </span>
      </div>
      <ol className={s.entries}>
        {entries.map((entry) => (
          <li key={entry.key}>
            <time dateTime={entry.time} title={entry.time}>
              {new Date(entry.time).toISOString().slice(11, 23)}
            </time>
            <strong data-level={entry.level}>{entry.level}</strong>
            <div className={s.event}>
              <span>{entry.event}</span>
              {entry.node && <span>{entry.node}</span>}
              {entry.attempt !== undefined && (
                <span>Attempt {entry.attempt}</span>
              )}
              {entry.status && <span>{entry.status}</span>}
              {entry.durationMs !== undefined && (
                <span>{entry.durationMs} ms</span>
              )}
            </div>
            <span className={s.source}>{entry.source}</span>
          </li>
        ))}
      </ol>
      {!entries.length && (
        <div className={s.empty}>
          {page.entries.length
            ? "No matching events"
            : "No events recorded yet"}
          {!!page.entries.length && (
            <Button
              variant="link"
              size="sm"
              onClick={() => {
                setLevel("");
                setQuery("");
              }}
            >
              Reset filters
            </Button>
          )}
        </div>
      )}
    </>
  );
}
