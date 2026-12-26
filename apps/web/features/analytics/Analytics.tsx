"use client";
import { Button, Input } from "@workflow/ui";
import Link from "next/link";
import { useState } from "react";
import { WorkspaceShell } from "../../components/WorkspaceShell";
import { useApiQuery } from "../../lib/api/useApi";
import { analytics } from "../workflow-builder/actions";
import { date, interval, outcomes } from "./report";
export default function Analytics() {
  const [end, setEnd] = useState(() => date(Date.now()));
  const [start, setStart] = useState(() => date(Date.now() - 6 * 86400000));
  const range = interval(start, end);
  const q = useApiQuery(
    ["analytics", range],
    () => analytics(range?.from ?? "", range?.until ?? ""),
    { enabled: !!range },
  );
  const days = q.data?.days ?? [],
    stats = outcomes(days);
  const max = Math.max(1, ...days.map((d) => d.total)),
    slow = Math.max(1, ...days.map((d) => d.duration ?? 0));
  return (
    <WorkspaceShell page="Analytics">
      <header className="mb-6 flex flex-wrap items-end gap-3">
        <h1 className="mr-auto text-3xl font-medium">Analytics</h1>
        <label htmlFor="from">
          From · UTC
          <Input
            type="date"
            id="from"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label htmlFor="end">
          Through · UTC
          <Input
            type="date"
            id="end"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <Button
          variant="outline"
          disabled={!range || q.isFetching}
          onClick={() => void q.refetch()}
        >
          Refresh
        </Button>
      </header>
      {!range ? (
        <p role="alert">Choose 1–93 consecutive days.</p>
      ) : q.error ? (
        <p role="alert">Could not load analytics. Try Refresh.</p>
      ) : q.isPending ? (
        <p role="status">Loading run totals…</p>
      ) : !days.length ? (
        <p>No runs queued in this range.</p>
      ) : (
        <div className="space-y-6 text-sm tabular-nums">
          <h2 className="text-lg">
            {stats.total} runs · {stats.active} active · {stats.cancelled}{" "}
            cancelled
          </h2>
          <p>
            {stats.succeeded} succeeded (
            {((stats.succeeded / stats.total) * 100).toFixed(1)}%) ·{" "}
            {stats.failed} failed (
            {((stats.failed / stats.total) * 100).toFixed(1)}%)
          </p>
          <section className="overflow-auto rounded-xl border bg-card p-4">
            <h2 className="font-medium">Activity by queue date</h2>
            <p className="mb-4 text-xs text-muted-foreground">
              Days with activity · Total runs in gray, failures in red · Mean
              time to finish in blue
            </p>
            <table className="w-full min-w-[470px] text-left">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Runs / failed</th>
                  <th>Duration</th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <tr className="border-t" key={d.day}>
                    <th className="py-2 font-normal">{d.day}</th>
                    <td className="w-2/5 pr-5">
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <div
                            className="h-2 rounded bg-muted-foreground/40"
                            style={{ width: `${(100 * d.total) / max}%` }}
                          >
                            <div
                              className="h-full rounded bg-destructive"
                              style={{
                                width: `${(100 * d.failed) / d.total}%`,
                              }}
                            />
                          </div>
                        </div>
                        {d.total} / {d.failed}
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <div
                            className="h-2 rounded bg-sky-600"
                            style={{
                              width: `${(100 * (d.duration ?? 0)) / slow}%`,
                            }}
                          />
                        </div>
                        {d.duration === null ? "—" : `${d.duration} ms`}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="min-w-0">
              <h2 className="mb-3 font-medium">Most executed workflows</h2>
              {q.data.workflows.map((w) => (
                <div
                  key={w.id}
                  className="flex justify-between gap-2 border-t py-2"
                >
                  <Link
                    className="truncate hover:underline"
                    href={`/builder?workflow=${w.id}`}
                  >
                    {w.name}
                  </Link>
                  <span className="shrink-0">
                    {w.total} runs · {w.failed} failed
                  </span>
                </div>
              ))}
            </section>
            <section>
              <h2 className="mb-3 font-medium">
                Slowest node types · mean attempt time
              </h2>
              {q.data.nodes.map((n) => (
                <div
                  key={n.kind}
                  className="flex flex-wrap justify-between gap-2 border-t py-2"
                >
                  <strong>{n.kind}</strong>
                  <span>
                    {n.duration} ms · {n.failed} of {n.attempts} failed
                  </span>
                </div>
              ))}
            </section>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
