import { ChartGantt, ChevronRight } from "lucide-react";
import type { TracePage } from "./run-traces";
import s from "./traces.module.css";

function ms(value: number) {
  return value > 0 && value < 0.01
    ? "<0.01 ms"
    : `${Number(value.toFixed(2))} ms`;
}

export function TraceList({ page }: { page: TracePage }) {
  if (!page.traces.length)
    return (
      <div
        className="flex flex-col items-center gap-2 p-5 text-center text-muted-foreground"
        role="status"
      >
        <ChartGantt aria-hidden="true" />
        <strong className="text-foreground">No traces found</strong>
        <p>
          Recent spans may still be arriving. Older traces expire after 72
          hours.
        </p>
      </div>
    );
  return (
    <>
      {page.limited && <p>Showing 20 traces.</p>}
      {page.traces.map((trace) => (
        <section
          key={trace.id}
          aria-label={`Trace ${trace.id}`}
          className={s.trace}
        >
          <header>
            <strong>Trace</strong>
            <code>{trace.id}</code>
            <time dateTime={trace.startedAt}>
              {trace.startedAt.replace("T", " ").replace("Z", " UTC")}
            </time>
          </header>
          <div className={s.row}>
            <span>
              {trace.limited ? "Partial trace · " : ""}
              {trace.spans.length} {trace.spans.length === 1 ? "span" : "spans"}
            </span>
            <span className="flex justify-between">
              <span>0 ms</span>
              <span>{ms(trace.duration)}</span>
            </span>
            <span>Duration</span>
          </div>
          {trace.spans.map((span) => {
            const scale = 100 / (trace.duration || 1);
            return (
              <details
                key={span.id}
                className={s.span}
                data-outcome={span.status}
              >
                <summary className={s.row}>
                  <span className={s.operation}>
                    <ChevronRight size={14} />
                    <span>
                      {span.name}
                      {span.node && <small>{span.node}</small>}
                    </span>
                  </span>
                  <span className={s.track} aria-hidden="true">
                    <span
                      style={{
                        left: `${span.offset * scale}%`,
                        width: `${span.duration * scale}%`,
                      }}
                    />
                  </span>
                  <span>{ms(span.duration)}</span>
                </summary>
                <div className={s.fields}>
                  <span>{span.service}</span>
                  <strong>{span.status}</strong>
                  {span.attempt && <span>Attempt {span.attempt}</span>}
                  <span>Start +{ms(span.offset)}</span>
                  <span>
                    Span <code>{span.id}</code>
                  </span>
                </div>
              </details>
            );
          })}
        </section>
      ))}
    </>
  );
}
