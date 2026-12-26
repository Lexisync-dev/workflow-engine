import type { RunDetail, WorkspaceRun } from "@workflow/contracts";
import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@workflow/ui";
import { useState } from "react";
import { useApiQuery } from "../../lib/api/useApi";
import { Changes } from "../versions/Changes";
import { inspectRun, versionSnapshot } from "../workflow-builder/actions";
import { JsonBlock } from "../workflow-builder/data-viewer/JsonBlock";
import { workflowKeys } from "../workflow-builder/query-keys";
import { compareNodes, recorded } from "./compare";
import { Playback } from "./Playback";

function useGraph(run: WorkspaceRun) {
  return useApiQuery(
    ["playback", run.workflowId, run.versionId],
    () => versionSnapshot(run.workflowId, run.versionId),
    { gcTime: 0, staleTime: Infinity },
  );
}
function GraphChanges({ a, b }: { a: WorkspaceRun; b: WorkspaceRun }) {
  const before = useGraph(a),
    after = useGraph(b);
  return (
    <section className="border-y py-2">
      <strong>
        Published graph · v{a.versionNo} → v{b.versionNo}
      </strong>
      {before.data && after.data ? (
        <Changes before={before.data} after={after.data} />
      ) : before.error || after.error ? (
        <p role="alert">
          Graph comparison unavailable.{" "}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              void before.refetch();
              void after.refetch();
            }}
          >
            Retry
          </Button>
        </p>
      ) : (
        <p>Loading versions…</p>
      )}
    </section>
  );
}
function useDetail(run: WorkspaceRun) {
  return useApiQuery(
    workflowKeys.detail(run.workflowId, run.id),
    () => inspectRun(run.workflowId, run.id),
    { gcTime: 0 },
  );
}
type Step = RunDetail["nodes"][number];
function summary(node?: Step) {
  if (!node) return "Absent";
  const last = node.attempts.at(-1);
  if (!last) return node.reusedFrom ? "Reused" : "Skipped";
  const ms = node.attempts.reduce(
    (sum, a) =>
      sum +
      (a.finishedAt ? Date.parse(a.finishedAt) - Date.parse(a.startedAt) : 0),
    0,
  );
  return (
    <span className={last.status === "failed" ? "text-destructive" : ""}>
      {last.status} · {ms} ms · {node.attempts.length - 1} retries
    </span>
  );
}
export function Comparison({
  a,
  b,
  close,
}: {
  a: WorkspaceRun;
  b: WorkspaceRun;
  close: () => void;
}) {
  const first = useDetail(a),
    second = useDetail(b);
  const [only, setOnly] = useState(false);
  const rows = compareNodes(first.data?.nodes ?? [], second.data?.nodes ?? []);
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <SheetContent className="w-full overflow-auto p-5 sm:max-w-6xl [--line:var(--border)]">
        <SheetTitle>Compare executions</SheetTitle>
        <SheetDescription>
          {a.workflowName} · Baseline and comparison
        </SheetDescription>
        {first.error || second.error ? (
          <p role="alert">
            Could not load both runs.{" "}
            <Button
              onClick={() => {
                void first.refetch();
                void second.refetch();
              }}
            >
              Retry
            </Button>
          </p>
        ) : first.data && second.data ? (
          <div className="space-y-4 text-sm">
            <div className="grid gap-4 md:grid-cols-2">
              {[first.data, second.data].map((detail, i) => (
                <section key={detail.id} className="min-w-0 space-y-2">
                  <strong>
                    {i ? "B" : "A"} · {detail.id.slice(0, 8)} · v
                    {detail.versionNo}
                  </strong>{" "}
                  · {detail.status} ·{" "}
                  {detail.finishedAt &&
                    Date.parse(detail.finishedAt) -
                      Date.parse(detail.queuedAt)}{" "}
                  ms
                  {detail.errorMessage && (
                    <p className="text-destructive">{detail.errorMessage}</p>
                  )}
                  <Playback run={i ? b : a} detail={detail} />
                  <details>
                    <summary>Workflow input</summary>
                    <JsonBlock value={detail.input} label="input" />
                  </details>
                </section>
              ))}
            </div>
            {a.versionId !== b.versionId && <GraphChanges a={a} b={b} />}
            <div className="flex flex-wrap justify-between border-b pb-3">
              <strong>
                {rows.filter((r) => r.fields.length).length} changed nodes ·{" "}
                {rows.filter((r) => r.route).length} path differences
              </strong>
              <label>
                <input
                  type="checkbox"
                  checked={only}
                  onChange={(e) => setOnly(e.target.checked)}
                />{" "}
                Changes only
              </label>
            </div>
            {rows
              .filter((r) => !only || r.fields.length)
              .map(({ id, before, after, fields, route }) => (
                <details key={id} className="border-b pb-3">
                  <summary className="cursor-pointer">
                    <strong>{after?.label || before?.label || id}</strong>{" "}
                    {route ? "· Path differs" : ""}{" "}
                    {fields.length ? "· Changed" : ""}
                    <span className="mt-1 grid grid-cols-2 gap-3 text-xs tabular-nums text-muted-foreground">
                      <span>A · {summary(before)}</span>
                      <span>B · {summary(after)}</span>
                    </span>
                  </summary>
                  <p className="my-2 font-mono text-xs break-all">
                    {fields.slice(0, 50).join(" · ")}
                    {fields.length > 50 ? " …" : ""}
                  </p>
                  <div className="grid gap-3 md:grid-cols-2">
                    {[before, after].map((n, i) => (
                      <div className="min-w-0" key={i ? "B" : "A"}>
                        {i ? "B" : "A"}
                        <JsonBlock value={recorded(n)} label={id} />
                      </div>
                    ))}
                  </div>
                </details>
              ))}
          </div>
        ) : (
          <p role="status">Loading both executions…</p>
        )}
      </SheetContent>
    </Sheet>
  );
}
