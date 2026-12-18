import type { RunSummary } from "@workflow/contracts";
import { ExternalLink, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { inspectTelemetry } from "../actions";
import type { RunTelemetry } from "../telemetry";
import styles from "../telemetry.module.css";

const ms = (value: number) =>
  value < 1
    ? `${Math.round(value * 1000)} µs`
    : `${Number(value.toFixed(2))} ms`;
function Link({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {label}
      <ExternalLink size={13} />
    </a>
  );
}
function Timeline({
  trace,
}: {
  trace: NonNullable<RunTelemetry["traces"]>[number];
}) {
  return (
    <section className={styles.trace}>
      <div className={styles.tools}>
        <strong>Trace {trace.id.slice(0, 12)}</strong>
        <small>
          {trace.spans.length} run spans · {ms(trace.duration)} total
        </small>
        {trace.href && <Link href={trace.href} label="Full trace" />}
      </div>
      {trace.spans.map((span) => (
        <div
          key={span.id}
          className={styles.span}
          title={`${span.service} · +${ms(span.offset)} · ${span.status}`}
        >
          <span>
            {span.node || span.name}
            <small>{span.status}</small>
          </span>
          <div className={styles.track}>
            <i
              data-status={span.status}
              style={{
                marginLeft: `${(100 * span.offset) / trace.duration}%`,
                width: `${(100 * span.duration) / trace.duration}%`,
              }}
            />
          </div>
          <small>
            {ms(span.duration)}
            <br />+{ms(span.offset)}
          </small>
        </div>
      ))}
      {trace.matched > trace.spans.length && (
        <small>
          Showing the first {trace.spans.length} of {trace.matched} matching
          spans.
        </small>
      )}
    </section>
  );
}
export function RunTelemetryPanel({
  workflowId,
  run,
  view,
}: {
  workflowId: string;
  run: RunSummary;
  view: "Logs" | "Traces";
}) {
  const [result, setResult] =
    useState<Awaited<ReturnType<typeof inspectTelemetry>>>();
  const [selectedTrace, selectTrace] = useState<string>();
  const refresh = useRef<() => void>(() => {});
  const [loading, setLoading] = useState(true);
  const { id, finishedAt } = run;
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      clearTimeout(timer);
      setLoading(true);
      const data = await inspectTelemetry(workflowId, id).catch(() => ({
        error: "Could not load run telemetry.",
      }));
      if (!active) return;
      setResult(data);
      setLoading(false);
      if (!finishedAt || Date.now() - Date.parse(finishedAt) < 30000)
        timer = setTimeout(load, 5000);
    }
    refresh.current = load;
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [workflowId, id, finishedAt]);
  const data = result && !("error" in result) ? result : undefined;
  const selected = data?.traces?.find((t) => t.id === selectedTrace);
  const rows = view === "Logs" ? data?.logs : data?.traces;
  return (
    <section aria-label={`Run ${view.toLowerCase()}`} className={styles.panel}>
      <div className={styles.tools}>
        <h3>{view}</h3>
        {rows && (
          <small>
            {rows.length} {view === "Logs" ? "event" : "trace"}
            {rows.length === 1 ? "" : "s"}
          </small>
        )}
        {data?.href && <Link href={data.href} label="Open in Grafana" />}
        <button
          type="button"
          className="outline"
          aria-label="Refresh telemetry"
          disabled={loading}
          onClick={() => refresh.current()}
        >
          <RefreshCw size={15} />
        </button>
      </div>
      {!result ? (
        <p role="status">Loading {view.toLowerCase()}…</p>
      ) : "error" in result ? (
        <p role="alert">{result.error}</p>
      ) : rows === null ? (
        <p role="alert">
          Could not load {view.toLowerCase()}. Try refreshing in a moment.
        </p>
      ) : !rows?.length ? (
        <p role="status">
          No {view.toLowerCase()} found for this run. New data can take a few
          seconds to arrive. Older runs may predate collection or fall outside
          retention.
        </p>
      ) : view === "Traces" ? (
        data?.traces?.map((trace) => <Timeline key={trace.id} trace={trace} />)
      ) : (
        <>
          {selected && (
            <>
              <button
                type="button"
                className="outline"
                onClick={() => selectTrace(undefined)}
              >
                Close trace
              </button>
              <Timeline trace={selected} />
            </>
          )}
          {data?.logs?.map((log) => (
            <div
              className={styles.log}
              key={`${log.time}-${log.event}-${log.spanId}`}
            >
              <time
                dateTime={log.time}
                title={new Date(log.time).toLocaleString()}
              >
                {new Date(log.time).toTimeString().slice(0, 8)}
                {log.time.slice(19, 23)}
              </time>
              <strong data-level={log.level}>{log.level}</strong>
              <div>
                <b>
                  {log.event} {log.node}
                </b>
                <small>
                  {[
                    log.service,
                    log.status,
                    log.duration === null ? null : ms(log.duration),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
              {data.traces?.some((t) => t.id === log.traceId) ? (
                <button
                  type="button"
                  className="outline"
                  onClick={(e) => {
                    selectTrace(log.traceId ?? undefined);
                    e.currentTarget.closest("section")?.scrollTo({ top: 0 });
                  }}
                >
                  Trace
                </button>
              ) : (
                log.href && <Link href={log.href} label="Trace" />
              )}
            </div>
          ))}
        </>
      )}
    </section>
  );
}
