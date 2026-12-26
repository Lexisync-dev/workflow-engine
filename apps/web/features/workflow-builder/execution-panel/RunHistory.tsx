import {
  type InfiniteData,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { RunDetail, RunPage, RunSummary } from "@workflow/contracts";
import { Button, Spinner, StatusBadge, toast } from "@workflow/ui";
import {
  Ban,
  Braces,
  ChevronDown,
  CircleCheck,
  CircleX,
  Clock3,
  LoaderCircle,
  Repeat2,
  RotateCcw,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  cancelRun,
  inspectRun,
  rerunWorkflow,
  retryDelivery,
  retryFailedRun,
  runHistory,
} from "../../../lib/api/actions";
import { isActiveStatus } from "../../../lib/executions/run-state";
import { apiMessage, unwrap } from "../../../lib/query/client";
import { workflowKeys } from "../../../lib/query/keys";
import { useApiMutation, useApiQuery } from "../../../lib/query/useApi";
import { usePreferences } from "../../../lib/stores/preferences";
import { DataViewer } from "../data-viewer/DataViewer";
import { ContinueRun } from "../debugger/Breakpoints";
import { historySnapshot } from "../expressions/expression-preview";
import { Glyph } from "../nodes/NodeGlyph";
import { useBuilderStore } from "../stores/useBuilderStore";
import x from "./execution.module.css";
import s from "./history.module.css";
import { RerunForm } from "./RerunForm";
import { type Diagnostic, RunDiagnostics } from "./RunDiagnostics";

function timestamp(value: string) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeZone: usePreferences.getState().zone || undefined,
    timeStyle: "medium",
  });
}
function duration(start: string, end: string) {
  const ms = Date.parse(end) - Date.parse(start);
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`;
}

const statusIcons = {
  succeeded: CircleCheck,
  failed: CircleX,
  running: LoaderCircle,
  waiting: Clock3,
  queued: Clock3,
  cancelled: Ban,
};

const shortTime = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export function RunRow({
  run,
  selected,
  disabled,
  onSelect,
}: {
  run: RunSummary;
  selected: boolean;
  disabled: boolean;
  onSelect: (id: string) => void;
}) {
  const zone = usePreferences((s) => s.zone);
  const Icon = statusIcons[run.status];
  const Source = run.retryOf ? RotateCcw : run.rerunOf ? Repeat2 : null;
  const type = run.retryOf ? "Retry" : run.rerunOf ? "Rerun" : "Run";
  const elapsed = run.finishedAt
    ? duration(run.queuedAt, run.finishedAt)
    : null;
  const description = [
    `${type} ${run.id}`,
    `v${run.versionNo}`,
    timestamp(run.queuedAt),
    run.status,
    elapsed,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <button
      type="button"
      className={s.row}
      aria-pressed={selected}
      disabled={disabled}
      onClick={() => onSelect(run.id)}
      title={description}
    >
      <span className={s.rowLine}>
        <time dateTime={run.queuedAt}>
          {zone
            ? new Date(run.queuedAt).toLocaleString(undefined, {
                timeZone: zone,
              })
            : shortTime.format(new Date(run.queuedAt))}
        </time>
        <span>{elapsed}</span>
      </span>
      <span className={s.rowLine}>
        <span className={s.outcome} data-state={run.status}>
          <Icon aria-hidden="true" size={14} />
          {run.status}
        </span>
        <span className={s.identity}>
          {Source && <Source size={12} aria-hidden="true" />}
          <span>v{run.versionNo}</span>
          <span aria-hidden="true">·</span>
          <span className="sr-only">{type} </span>
          <code>{run.id.slice(0, 8)}</code>
        </span>
      </span>
    </button>
  );
}

type RunControls = {
  onUseForPreview?: (run: RunDetail) => void;
  pending: "retry" | "rerun" | "cancel" | null;
  onCancel: (run: RunDetail) => void;
  onDispatch: (
    run: RunDetail,
    action: "retry" | "rerun",
    inputText?: string,
  ) => void;
};

export type HistoryDispatch = (
  runId: string,
  versionNo: number,
  uncertain: boolean,
) => void;
export function RunHistory({
  onHistoryDispatch,
  workflowId,
  active,
  diagnostic,
  initialRunId,
}: {
  onHistoryDispatch: HistoryDispatch;
  diagnostic?: Diagnostic;
  initialRunId?: string | null;
  workflowId: string;
  active: boolean;
}) {
  const client = useQueryClient();
  const setPreview = useBuilderStore((s) => s.actions.setPreview);
  const history = useInfiniteQuery({
    queryKey: workflowKeys.history(workflowId),
    queryFn: ({ pageParam }) => unwrap(runHistory(workflowId, pageParam)),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next,
    gcTime: 0,
  });
  const rows = history.data?.pages.flatMap((page) => page.runs) ?? [];
  const [selection, select] = useState(initialRunId);
  const selected = selection ?? rows[0]?.id;
  const cancelRequest = useApiMutation(cancelRun);
  const rerun = useApiMutation(rerunWorkflow);
  const deliver = useApiMutation(retryDelivery);
  const retry = useApiMutation(retryFailedRun);

  const update = useCallback(
    ({ id, status, finishedAt }: RunSummary) => {
      client.setQueryData<InfiniteData<RunPage>>(
        workflowKeys.history(workflowId),
        (prev) =>
          prev && {
            ...prev,
            pages: prev.pages.map((page) => ({
              ...page,
              runs: page.runs.map((row) =>
                row.id === id ? { ...row, status, finishedAt } : row,
              ),
            })),
          },
      );
    },
    [client, workflowId],
  );
  const [pending, setPending] = useState<RunControls["pending"]>(null);
  const list = useRef<HTMLElement>(null);

  const [horizontal, orient] = useState(false);
  const long = rows.length > 60;
  useEffect(() => {
    const element = list.current;
    if (!element || !long) return;
    const observer = new ResizeObserver(() =>
      orient(getComputedStyle(element).flexDirection === "row"),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [long]);
  const virtual = useVirtualizer({
    count: rows.length,
    getScrollElement: () => list.current,
    estimateSize: () => (horizontal ? 198 : 51),
    horizontal,
    enabled: long,
    overscan: 6,
    getItemKey: (i) => rows[i].id,
  });
  useEffect(() => {
    if (long && virtual.options.horizontal === horizontal) virtual.measure();
  }, [virtual, long, horizontal]);
  async function cancel(run: RunDetail) {
    if (pending || selected !== run.id || !isActiveStatus(run.status)) return;
    setPending("cancel");
    try {
      const response = await cancelRequest.mutateAsync([workflowId, run.id]);
      update({ ...run, status: response.status });
      toast.success("Run cancelled");
    } catch (error) {
      toast.error(
        apiMessage(
          error,
          "Could not confirm cancellation. Check the refreshed run status.",
        ),
      );
    } finally {
      // The worker may have finished first. Read the authoritative attempts and timestamps.
      void client.resetQueries({
        queryKey: workflowKeys.detail(workflowId, run.id),
      });
      setPending(null);
    }
  }

  async function dispatch(
    run: RunDetail,
    action: "retry" | "rerun",
    inputText?: string,
  ) {
    if (pending || selected !== run.id) return;
    const delivery =
      action === "retry" &&
      run.status === "queued" &&
      !!(run.retryOf || run.rerunOf);
    if (
      action === "retry" &&
      !delivery &&
      !(run.status === "failed" && run.failedNode)
    )
      return;
    setPending(action);
    try {
      const response =
        action === "rerun"
          ? await rerun.mutateAsync([workflowId, run.id, inputText])
          : delivery
            ? await deliver.mutateAsync([run.id])
            : await retry.mutateAsync([workflowId, run.id]);
      if (!response.dispatched)
        toast.warning(
          "Run saved. Delivery is unconfirmed. Use Retry delivery on the queued run.",
        );
      else
        toast.success(
          action === "rerun"
            ? "Rerun requested"
            : delivery
              ? "Delivery requested"
              : "Retry requested",
        );
      select(response.runId);
      onHistoryDispatch(response.runId, run.versionNo, !response.dispatched);
      void client.resetQueries({ queryKey: workflowKeys.history(workflowId) });
      list.current?.scrollTo({ top: 0, left: 0 });
    } catch (error) {
      toast.error(
        apiMessage(
          error,
          "Could not confirm the request. Refresh history before trying again.",
        ),
      );
    } finally {
      setPending(null);
    }
  }

  if (!rows.length && !history.isFetching && !history.error)
    return (
      <p className={s.message}>
        No worker runs yet. Publish and run this workflow to see its history.
      </p>
    );
  return (
    <div className={s.layout}>
      <nav ref={list} className={s.runs} aria-label="Workflow runs">
        {long ? (
          <div
            style={{
              position: "relative",
              flex: "none",
              ...(horizontal
                ? { width: virtual.getTotalSize(), height: 52 }
                : { height: virtual.getTotalSize() }),
            }}
          >
            {virtual.getVirtualItems().map((item) => {
              const row = rows[item.index];
              return (
                <div
                  key={row.id}
                  data-index={item.index}
                  ref={virtual.measureElement}
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    width: horizontal ? 198 : "100%",
                    transform: horizontal
                      ? `translateX(${item.start}px)`
                      : `translateY(${item.start}px)`,
                  }}
                >
                  <RunRow
                    run={row}
                    selected={selected === row.id}
                    disabled={!!pending}
                    onSelect={select}
                  />
                </div>
              );
            })}
          </div>
        ) : (
          rows.map((row) => (
            <RunRow
              key={row.id}
              run={row}
              selected={selected === row.id}
              disabled={!!pending}
              onSelect={select}
            />
          ))
        )}
        {history.isFetching ? (
          <Spinner className="m-4" />
        ) : history.error ? (
          <div role="alert" className="p-2 text-sm">
            {apiMessage(history.error, "Could not load execution history.")}
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                history.isFetchNextPageError
                  ? void history.fetchNextPage()
                  : void history.refetch()
              }
            >
              Try again
            </Button>
          </div>
        ) : (
          history.hasNextPage && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void history.fetchNextPage()}
            >
              Load older runs
            </Button>
          )
        )}
      </nav>
      {selected && diagnostic && (
        <RunDiagnostics
          kind={diagnostic}
          key={`${diagnostic}:${selected}`}
          workflowId={workflowId}
          runId={selected}
          active={active}
          update={update}
        />
      )}
      {selected && (
        <SelectedRun
          hidden={!!diagnostic}
          key={selected}
          active={active && !diagnostic && pending !== "cancel"}
          workflowId={workflowId}
          runId={selected}
          update={update}
          pending={pending}
          onUseForPreview={(run) => {
            setPreview({ source: "history", history: historySnapshot(run) });
            toast.success("Run selected for expression previews");
          }}
          onCancel={cancel}
          onDispatch={dispatch}
        />
      )}
    </div>
  );
}

function SelectedRun({
  hidden,
  active,
  workflowId,
  runId,
  update,
  ...controls
}: RunControls & {
  hidden: boolean;
  workflowId: string;
  runId: string;
  active: boolean;
  update: (run: RunSummary) => void;
}) {
  const { data: detail, error } = useApiQuery(
    workflowKeys.detail(workflowId, runId),
    () => inspectRun(workflowId, runId),
    {
      enabled: active,
      gcTime: 0,
      refetchInterval: ({ state }) =>
        !state.error && isActiveStatus(state.data?.status) ? 2000 : false,
    },
  );
  useEffect(() => {
    if (active && detail) update(detail);
  }, [active, detail, update]);
  if (hidden && !detail) return null;
  if (error && !hidden)
    return (
      <p className={s.message} role="alert">
        {apiMessage(
          error,
          "Could not load this run. Refresh history to try again.",
        )}
      </p>
    );
  return detail ? (
    <RunInspector hidden={hidden} run={detail} {...controls} />
  ) : (
    <div className={s.message}>
      <Spinner /> Loading run…
    </div>
  );
}

export function RunInspector({
  hidden,
  run,
  pending,
  onCancel,
  onDispatch,
  onUseForPreview,
}: RunControls & { run: RunDetail; hidden?: boolean }) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [rerunOpen, setRerunOpen] = useState(false);
  const cancelling = pending === "cancel";
  const retrying = pending === "retry";
  const failed =
    run.status === "failed"
      ? run.nodes.find((n) => n.id === run.failedNode)
      : undefined;
  const retryNode = run.nodes.find((n) => n.id === run.retryNode);
  const [expanded, expand] = useState<string | undefined>(
    () =>
      run.failedNode ??
      run.retryNode ??
      run.nodes.find((n) => n.attempts.length)?.id ??
      run.nodes[0]?.id,
  );
  const active = isActiveStatus(run.status);
  return (
    <section hidden={hidden} className={s.detail} aria-label="Run details">
      <div className={s.line}>
        <h3 title={run.id}>
          Run {run.id.slice(0, 8)}{" "}
          <span className={s.meta}>Version {run.versionNo}</span>
        </h3>
        <StatusBadge status={run.status} className={x.status} />
      </div>
      <p className={s.meta}>
        Queued {timestamp(run.queuedAt)}
        {run.wait &&
          !run.wait.breakpoint &&
          ` · Waiting until ${timestamp(run.wait.resumeAt)}`}
        {run.finishedAt && ` · ${duration(run.queuedAt, run.finishedAt)} total`}
      </p>
      {run.wait?.breakpoint && (
        <ContinueRun
          failure={run.wait.failure}
          key={run.id + run.wait.nodeKey + String(run.wait.failure)}
          id={run.id}
          nodeKey={run.wait.nodeKey}
        />
      )}
      {run.errorOf && (
        <p className={s.meta}>
          Triggered by failed run{" "}
          <code title={run.errorOf}>{run.errorOf.slice(0, 8)}</code>
        </p>
      )}
      {run.rerunOf && (
        <p className={s.meta}>
          Rerun of {run.rerunOf.slice(0, 8)} from the trigger
        </p>
      )}
      {run.retryOf && (
        <p className={s.meta}>
          Retry of {run.retryOf.slice(0, 8)} from{" "}
          {retryNode?.label || run.retryNode}. Successful upstream outputs are
          reused.
        </p>
      )}
      {run.errorMessage && <p className={s.error}>{run.errorMessage}</p>}
      {rerunOpen && (
        <RerunForm
          run={run}
          busy={pending === "rerun"}
          close={() => setRerunOpen(false)}
          submit={(text) => onDispatch(run, "rerun", text)}
        />
      )}
      {failed && !rerunOpen && (
        <div className={s.retry}>
          <div>
            <strong>Resume at {failed.label || failed.id}</strong>
            <p className={s.meta}>
              Uses the original input and published version {run.versionNo}.
              Successful steps are reused.
            </p>
          </div>
          <Button
            size="sm"
            disabled={retrying}
            onClick={() => onDispatch(run, "retry")}
          >
            {retrying ? <Spinner /> : <RotateCcw />}
            {retrying ? "Requesting retry…" : "Retry from failed node"}
          </Button>
        </div>
      )}
      {run.status === "failed" && !failed && (
        <p className={s.meta}>This failure has no retryable node.</p>
      )}
      {!rerunOpen && (
        <div className={s.runActions}>
          {active && (confirmCancel || cancelling) ? (
            <>
              <p className={s.meta}>
                Cancel run {run.id.slice(0, 8)}? This stops further steps.
                Completed work and external effects cannot be undone.
              </p>
              <Button
                size="sm"
                variant="outline"
                disabled={cancelling}
                onClick={() => setConfirmCancel(false)}
              >
                Keep run
              </Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={cancelling}
                onClick={() => onCancel(run)}
              >
                {cancelling ? <Spinner /> : <Ban />}
                {cancelling ? "Cancelling…" : "Confirm cancellation"}
              </Button>
            </>
          ) : (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={!!pending}
                onClick={() => setRerunOpen(true)}
              >
                <Repeat2 />
                Rerun
              </Button>
              {!active && onUseForPreview && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!!pending}
                  onClick={() => onUseForPreview(run)}
                >
                  <Braces />
                  Use for previews
                </Button>
              )}
              {run.status === "queued" && (run.retryOf || run.rerunOf) && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={retrying}
                  onClick={() => onDispatch(run, "retry")}
                >
                  {retrying ? <Spinner /> : <RotateCcw />}Retry delivery
                </Button>
              )}
              {active && (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-destructive"
                  disabled={retrying}
                  onClick={() => setConfirmCancel(true)}
                >
                  <Ban />
                  Cancel run
                </Button>
              )}
            </>
          )}
        </div>
      )}
      <details className={s.trigger}>
        <summary>Workflow input</summary>
        <DataViewer initial="JSON" value={run.input} label="workflow input" />
      </details>
      {run.nodes.map((node) => {
        const open = expanded === node.id;
        const latest = node.attempts.at(-1);
        const status =
          run.wait?.nodeKey === node.id
            ? "waiting"
            : latest?.status === "succeeded" && latest.errorMessage
              ? "error handled"
              : (latest?.status ?? (active ? "pending" : "not executed"));
        return (
          <article className={s.node} key={node.id}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => expand(open ? undefined : node.id)}
            >
              <Glyph kind={node.kind} />
              <span className={s.label}>
                {node.label || node.id}
                <small>
                  {node.kind} · {node.id}
                  {node.loopProgress
                    ? ` · ${node.loopProgress.completed}/${node.loopProgress.total} batches · ${node.loopProgress.processed}/${node.loopProgress.items} items`
                    : null}
                  {node.joinCounts
                    ? ` · ${node.joinCounts.pairs} pairs · ${node.joinCounts.unmatchedLeft} left unmatched · ${node.joinCounts.unmatchedRight} right unmatched`
                    : null}
                  {node.appendCounts
                    ? ` · ${node.appendCounts.collections} active · ${node.appendCounts.items} items`
                    : null}
                  {node.summaryCounts
                    ? ` · ${node.summaryCounts.input} in · ${node.summaryCounts.output} ${node.kind === "groupBy" ? (node.summaryCounts.output === 1 ? "group" : "groups") : "out"}`
                    : null}
                  {node.itemCounts
                    ? ` · ${node.itemCounts.matched} kept · ${node.itemCounts.excluded} excluded`
                    : null}
                  {node.matchedPorts?.length
                    ? ` · Matched ${node.matchedPorts.map((p) => p.label).join(", ")}`
                    : null}
                </small>
              </span>
              {latest?.finishedAt && (
                <span className={s.elapsed} title="Latest attempt duration">
                  {duration(latest.startedAt, latest.finishedAt)}
                </span>
              )}
              <StatusBadge className={x.status} status={status} />
              <ChevronDown size={16} />
            </button>
            {open && (
              <div className={s.payload}>
                {node.reusedFrom && (
                  <p className={s.meta}>Reused from run {node.reusedFrom}</p>
                )}
                {!node.attempts.length ? (
                  <p className={s.meta}>
                    {active
                      ? "No attempt yet."
                      : "This node did not execute in this run."}
                  </p>
                ) : (
                  <>
                    <div>
                      <h4>Input</h4>
                      {node.inputs.length === 0 && <p>No recorded input</p>}
                      {node.inputs.map(
                        ({ source, sourcePort, targetPort, value }) => {
                          const parent = run.nodes.find((n) => n.id === source);
                          const label = parent?.label;
                          const branch =
                            parent?.matchedPorts?.find(
                              (port) => port.id === sourcePort,
                            )?.label ?? sourcePort;
                          return (
                            <div
                              key={JSON.stringify([
                                source,
                                sourcePort,
                                targetPort,
                              ])}
                            >
                              <p className={s.meta}>
                                {targetPort && `${targetPort} ← `}
                                {source
                                  ? `${label || source} · ${branch}`
                                  : "Trigger"}
                              </p>
                              <DataViewer
                                initial="JSON"
                                value={value}
                                label={`${node.label || node.id} input from ${label || source || "trigger"} · ${branch}`}
                              />
                            </div>
                          );
                        },
                      )}
                    </div>
                    <div>
                      <h4>Output</h4>
                      {node.matchedPorts?.length ? (
                        <p className={s.meta}>
                          Matched outputs ·{" "}
                          {node.matchedPorts
                            .map((port) => port.label)
                            .join(", ")}
                        </p>
                      ) : null}
                      {node.attempts.map((a) => (
                        <div key={a.attempt}>
                          <p className={s.meta}>
                            Attempt {a.attempt} · {a.status}
                            {a.finishedAt &&
                              ` · ${duration(a.startedAt, a.finishedAt)}`}
                          </p>
                          {a.errorMessage && (
                            <p className={s.error}>{a.errorMessage}</p>
                          )}
                          {a.output === null ? (
                            <p>No recorded output</p>
                          ) : (
                            <DataViewer
                              initial="JSON"
                              compare={
                                node.inputs.length === 1
                                  ? node.inputs[0].value
                                  : node.inputs.map((i) => i.value)
                              }
                              value={a.output}
                              label={`${node.label || node.id} attempt ${a.attempt} output`}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
