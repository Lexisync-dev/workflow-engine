"use client";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { ExecutionFilters, WorkspaceRun } from "@workflow/contracts";
import {
  Button,
  Input,
  NativeSelect,
  NativeSelectOption,
  StatusBadge,
} from "@workflow/ui";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { WorkspaceShell } from "../../components/WorkspaceShell";
import { apiMessage, unwrap } from "../../lib/api/query";
import { useApiQuery } from "../../lib/api/useApi";
import { displayTime, usePreferences } from "../../lib/preferences";
import { listWorkflows, workspaceRuns } from "../workflow-builder/actions";
import { isActiveStatus } from "../workflow-builder/execution-panel/run-state";
import { workflowKeys } from "../workflow-builder/query-keys";
import { Comparison } from "./Comparison";
import { ExecutionDetails } from "./ExecutionDetails";
import { dateRange, statistics } from "./feed";

export default function Executions() {
  const [baseline, pick] = useState<WorkspaceRun>();
  const [other, compare] = useState<WorkspaceRun>();
  const [selected, select] = useState<WorkspaceRun>();
  const workflows = useApiQuery(workflowKeys.list, listWorkflows);
  const [workflowId, filter] = useState("");
  const [status, setStatus] = useState<ExecutionFilters["status"]>();
  const [day, setDay] = useState("");
  const [live, setLive] = useState(true);
  const days = usePreferences((s) => s.days);
  const [all, showAll] = useState(false);
  const [now] = useState(Date.now);
  const filters = {
    workflowId,
    status,
    ...(day
      ? dateRange(day)
      : days && !all
        ? { from: new Date(now - days * 86400000).toISOString() }
        : {}),
  };
  const feed = useInfiniteQuery({
    queryKey: ["workspace-runs", filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(workspaceRuns({ ...filters, before: pageParam })),
    getNextPageParam: (page) => page.next,
    refetchInterval: live ? 5000 : false,
    gcTime: 0,
  });
  const rows = feed.data?.pages.flatMap((p) => p.runs) ?? [];
  const stats = statistics(rows);
  return (
    <WorkspaceShell page="Executions">
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-3xl font-medium tracking-tight">
          Executions
        </h1>
        <Button
          variant="outline"
          size="sm"
          aria-pressed={live}
          onClick={() => setLive(!live)}
        >
          {live ? "Pause updates" : "Resume updates"}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={feed.isFetching}
          aria-label="Refresh executions"
          onClick={() => void feed.refetch()}
        >
          <RefreshCw />
        </Button>
      </header>
      <div className="flex flex-wrap gap-2">
        <NativeSelect
          className="max-w-60"
          aria-label="Workflow"
          value={workflowId}
          onChange={(e) => filter(e.target.value)}
        >
          <NativeSelectOption value="">All workflows</NativeSelectOption>
          {workflows.data?.map((w) => (
            <NativeSelectOption key={w.id} value={w.id}>
              {w.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Execution status"
          value={status ?? ""}
          onChange={(e) =>
            setStatus(
              (e.target.value || undefined) as ExecutionFilters["status"],
            )
          }
        >
          <NativeSelectOption value="">All statuses</NativeSelectOption>
          {[
            "queued",
            "running",
            "waiting",
            "succeeded",
            "failed",
            "cancelled",
          ].map((s) => (
            <NativeSelectOption key={s} value={s}>
              {s[0].toUpperCase() + s.slice(1)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Input
          className="w-44"
          type="date"
          value={day}
          aria-label="Local execution date"
          onChange={(e) => setDay(e.target.value)}
        />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            filter("");
            showAll(true);
            setStatus(undefined);
            setDay("");
          }}
        >
          Clear filters
        </Button>
      </div>
      <p className="my-4 text-sm text-muted-foreground">
        {days > 0 && !day && !all && `Last ${days} days · `}
        {rows.length} runs shown · {stats.failed} failed
        {stats.average !== null &&
          ` · Average completed duration ${stats.average.toLocaleString()} ms`}
      </p>
      {feed.error && (
        <p role="alert">
          {apiMessage(feed.error, "Could not refresh executions. Try again.")}
        </p>
      )}
      {feed.isPending && <p role="status">Loading executions…</p>}
      {feed.isSuccess && !rows.length && (
        <p className="py-8">
          No executions match these filters.{" "}
          <Link href="/" className="underline">
            Open workflows
          </Link>
        </p>
      )}
      {baseline && (
        <div className="flex items-center justify-between bg-muted p-2 text-sm">
          Compare {baseline.id.slice(0, 8)} with another completed run of{" "}
          {baseline.workflowName}
          <Button variant="ghost" onClick={() => pick(undefined)}>
            Cancel
          </Button>
        </div>
      )}
      {baseline && other && (
        <Comparison a={baseline} b={other} close={() => compare(undefined)} />
      )}
      <ul className="divide-y">
        {rows.map((run) => (
          <li key={run.id} className="flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1">
              <ExecutionRow run={run} open={() => select(run)} />
            </div>
            <Button
              size="sm"
              variant="ghost"
              disabled={
                isActiveStatus(run.status) ||
                (!!baseline &&
                  (baseline.workflowId !== run.workflowId ||
                    baseline.id === run.id))
              }
              onClick={() => (baseline ? compare(run) : pick(run))}
            >
              {baseline?.id === run.id ? "Baseline" : "Compare"}
            </Button>
          </li>
        ))}
      </ul>
      {feed.hasNextPage && (
        <Button
          className="mt-5"
          variant="outline"
          onClick={() => void feed.fetchNextPage()}
          disabled={feed.isFetching}
        >
          Load older executions
        </Button>
      )}
      {selected && (
        <ExecutionDetails run={selected} close={() => select(undefined)} />
      )}
    </WorkspaceShell>
  );
}
function ExecutionRow({ run, open }: { run: WorkspaceRun; open: () => void }) {
  const zone = usePreferences((s) => s.zone);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 py-3 text-sm sm:gap-4">
      <Link
        className="min-w-36 flex-1 truncate font-medium hover:underline"
        href={`/builder?workflow=${run.workflowId}`}
      >
        {run.workflowName}
      </Link>
      <span className="w-24 text-muted-foreground">
        v{run.versionNo} · {run.id.slice(0, 8)}
      </span>
      <span className="w-24">
        <StatusBadge status={run.status} />
      </span>
      <time className="w-44 text-muted-foreground" dateTime={run.queuedAt}>
        {displayTime(run.queuedAt, zone)}
      </time>
      <span className="w-24 text-right tabular-nums">
        {run.finishedAt
          ? `${(Date.parse(run.finishedAt) - Date.parse(run.queuedAt)).toLocaleString()} ms`
          : "—"}
      </span>
      <Button
        variant="outline"
        size="sm"
        onClick={open}
        aria-label={`Inspect run ${run.id.slice(0, 8)}`}
      >
        Inspect
      </Button>
    </div>
  );
}
