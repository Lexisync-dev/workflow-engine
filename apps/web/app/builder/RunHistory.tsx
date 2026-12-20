import type { RunDetail, RunPage, RunSummary } from "@workflow/contracts";
import { Button, Spinner, StatusBadge, toast } from "@workflow/ui";
import {
  Ban,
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
} from "./actions";
import s from "./history.module.css";
import { Glyph } from "./NodeGlyph";
import { RerunForm } from "./RerunForm";
import { type Diagnostic, RunDiagnostics } from "./RunDiagnostics";

function timestamp(value: string) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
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
          {shortTime.format(new Date(run.queuedAt))}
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
  const [page, setPage] = useState<RunPage>({ runs: [], next: null });
  const [query, load] = useState<{ before?: string }>({});
  const [selected, select] = useState<string | undefined>(
    initialRunId ?? undefined,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [pending, setPending] = useState<RunControls["pending"]>(null);
  const [detailRevision, refreshDetail] = useState(0);
  const list = useRef<HTMLElement>(null);

  async function cancel(run: RunDetail) {
    if (
      pending ||
      selected !== run.id ||
      (run.status !== "queued" && run.status !== "running")
    )
      return;
    setPending("cancel");
    try {
      const response = await cancelRun(workflowId, run.id);
      if ("error" in response) {
        toast.error(response.error);
        return;
      }
      setPage((prev) => ({
        ...prev,
        runs: prev.runs.map((row) =>
          row.id === response.runId ? { ...row, status: response.status } : row,
        ),
      }));
      toast.success("Run cancelled");
    } catch {
      toast.error(
        "Could not confirm cancellation. Check the refreshed run status.",
      );
    } finally {
      // The worker may have finished first. Read the authoritative attempts and timestamps.
      refreshDetail((n) => n + 1);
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
          ? await rerunWorkflow(workflowId, run.id, inputText)
          : delivery
            ? await retryDelivery(run.id)
            : await retryFailedRun(workflowId, run.id);
      if ("error" in response) {
        toast.error(response.error);
        return;
      }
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
      load({});
      list.current?.scrollTo({ top: 0, left: 0 });
    } catch {
      toast.error(
        "Could not confirm the request. Refresh history before trying again.",
      );
    } finally {
      setPending(null);
    }
  }

  useEffect(() => {
    let closed = false;
    async function fetchPage() {
      setLoading(true);
      setError("");
      try {
        const response = await runHistory(workflowId, query.before);
        if (closed) return;
        if ("error" in response) {
          setError(response.error);
          return;
        }
        setPage((prev) =>
          query.before
            ? { runs: [...prev.runs, ...response.runs], next: response.next }
            : response,
        );
        select((prev) => prev ?? response.runs[0]?.id);
      } catch {
        if (!closed) setError("Could not load execution history.");
      } finally {
        if (!closed) setLoading(false);
      }
    }
    void fetchPage();
    return () => {
      closed = true;
    };
  }, [workflowId, query]);

  const update = useCallback(({ id, status, finishedAt }: RunSummary) => {
    setPage((prev) => ({
      ...prev,
      runs: prev.runs.map((row) =>
        row.id === id ? { ...row, status, finishedAt } : row,
      ),
    }));
  }, []);

  if (!page.runs.length && !loading && !error)
    return (
      <p className={s.message}>
        No worker runs yet. Publish and run this workflow to see its history.
      </p>
    );
  return (
    <div className={s.layout}>
      <nav ref={list} className={s.runs} aria-label="Workflow runs">
        {page.runs.map((row) => (
          <RunRow
            key={row.id}
            run={row}
            selected={selected === row.id}
            disabled={!!pending}
            onSelect={select}
          />
        ))}
        {loading ? (
          <Spinner className="m-4" />
        ) : error ? (
          <div role="alert" className="p-2 text-sm">
            {error}
            <Button
              size="sm"
              variant="outline"
              onClick={() => load({ ...query })}
            >
              Try again
            </Button>
          </div>
        ) : (
          page.next && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => load({ before: page.next ?? undefined })}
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
          key={`${selected}:${detailRevision}`}
          active={active && !diagnostic && pending !== "cancel"}
          workflowId={workflowId}
          runId={selected}
          update={update}
          pending={pending}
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
  const [detail, setDetail] = useState<RunDetail>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!active) return;
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function fetchDetail() {
      try {
        const response = await inspectRun(workflowId, runId);
        if (closed) return;
        if ("error" in response) {
          setError(response.error);
          return;
        }
        setError("");
        setDetail(response);
        update(response);
        if (response.status === "queued" || response.status === "running")
          timer = setTimeout(fetchDetail, 2000);
      } catch {
        if (!closed)
          setError("Could not load this run. Refresh history to try again.");
      }
    }
    void fetchDetail();
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [active, workflowId, runId, update]);
  if (hidden && !detail) return null;
  if (error && !hidden)
    return (
      <p className={s.message} role="alert">
        {error}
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
  const active = run.status === "queued" || run.status === "running";
  return (
    <section hidden={hidden} className={s.detail} aria-label="Run details">
      <div className={s.line}>
        <h3>
          Version {run.versionNo} · Run {run.id.slice(0, 8)}
        </h3>
        <StatusBadge status={run.status} className={s.status} />
      </div>
      <p className={s.meta}>
        Queued {timestamp(run.queuedAt)}
        {run.finishedAt && ` · ${duration(run.queuedAt, run.finishedAt)} total`}
      </p>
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
        <pre>{JSON.stringify(run.input, null, 2)}</pre>
      </details>
      {run.nodes.map((node) => {
        const open = expanded === node.id;
        const status =
          node.attempts.at(-1)?.status ?? (active ? "pending" : "not executed");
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
                </small>
              </span>
              <StatusBadge className={s.status} status={status} />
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
                      {node.inputs.map(({ source, sourcePort, value }) => {
                        const label = run.nodes.find(
                          (n) => n.id === source,
                        )?.label;
                        return (
                          <div key={JSON.stringify([source, sourcePort])}>
                            <p className={s.meta}>
                              {source
                                ? `${label || source} · ${sourcePort}`
                                : "Trigger"}
                            </p>
                            <pre>{JSON.stringify(value, null, 2)}</pre>
                          </div>
                        );
                      })}
                    </div>
                    <div>
                      <h4>Output</h4>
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
                            <pre>{JSON.stringify(a.output, null, 2)}</pre>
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
