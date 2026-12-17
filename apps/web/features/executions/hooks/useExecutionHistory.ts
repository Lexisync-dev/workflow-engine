import type {
  PlaygroundEntry,
  RunDetail,
  RunSummary,
} from "@workflow/contracts";
import { useEffect, useState } from "react";
import {
  cancelRun,
  inspectRun,
  listRuns,
  rerunWorkflow,
  retryDelivery,
  retryFailedRun,
} from "../actions";
export function useExecutionHistory(
  workflow: PlaygroundEntry,
  onNewRun: (id: string, version: number) => void,
) {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [pageRequest, setPageRequest] = useState<{
    before?: string;
    target?: string;
  }>({});
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [id, select] = useState("");
  const [detail, setDetail] = useState<RunDetail>();
  const [sending, setSending] = useState(false);
  const [actionError, setActionError] = useState("");
  async function cancel() {
    if (
      !detail ||
      sending ||
      !window.confirm(
        `Cancel run ${detail.id.slice(0, 8)}? Completed results will be kept. Work already in progress may finish, but its output will be discarded.`,
      )
    )
      return;
    setSending(true);
    setActionError("");
    try {
      const result = await cancelRun(workflow.id, detail.id);
      if ("error" in result) setActionError(result.error);
      else setDetail(undefined);
    } catch {
      setActionError(
        "Could not confirm cancellation. Check the run status before trying again.",
      );
    } finally {
      setSending(false);
    }
  }
  async function start(mode: "retry" | "rerun", text?: string) {
    if (!detail || sending) return;
    setSending(true);
    setActionError("");
    try {
      const result =
        mode === "rerun"
          ? await rerunWorkflow(workflow.id, detail.id, text)
          : detail.status === "queued"
            ? await retryDelivery(detail.id)
            : await retryFailedRun(workflow.id, detail.id);
      if ("error" in result) {
        setActionError(result.error);
        return;
      }
      if (!result.dispatched)
        setActionError(
          "Run saved. Queue delivery unconfirmed. Use Retry delivery when Redis is available.",
        );
      select(result.runId);
      setPageRequest({ target: result.runId });
      if (mode === "rerun" || detail.status === "failed")
        onNewRun(result.runId, detail.versionNo);
    } catch {
      setActionError(
        "Connection interrupted. Refresh history to check the run status.",
      );
    } finally {
      setSending(false);
    }
  }
  const [detailError, setDetailError] = useState("");
  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    setError("");
    async function load() {
      const cursor = pageRequest.before;
      const page = await listRuns(workflow.id, cursor).catch(() => ({
        error: "Could not load history.",
      }));
      if (cancelled) return;
      setBusy(false);
      if ("error" in page) {
        setError(page.error);
        return;
      }
      setRuns((old) => (cursor ? [...old, ...page.runs] : page.runs));
      setNext(page.next);
      if (!cursor) select(pageRequest.target ?? page.runs[0]?.id ?? "");
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [workflow.id, pageRequest]);
  useEffect(() => {
    if (!id || sending) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    setDetailError("");
    async function read() {
      const result = await inspectRun(workflow.id, id).catch(() => ({
        error: "Could not load run.",
      }));
      if (cancelled) return;
      if ("error" in result) {
        setDetailError(result.error);
        return;
      }
      setDetail(result);
      setRuns((old) =>
        old.map((r) =>
          r.id === id
            ? {
                ...r,
                status: result.status,
                finishedAt: result.finishedAt,
                startedAt: result.startedAt,
              }
            : r,
        ),
      );
      if (!result.finishedAt) timer = setTimeout(read, 1500);
    }
    void read();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [workflow.id, id, sending]);
  return {
    runs,
    next,
    setPageRequest,
    busy,
    error,
    id,
    select,
    detail,
    sending,
    actionError,
    setActionError,
    cancel,
    start,
    detailError,
  };
}
