import type { PlaygroundResult } from "@workflow/contracts";
import { toast } from "@workflow/ui";
import { useEffect, useRef, useState } from "react";
import { runResult } from "../../../lib/api/actions";
import { isActiveStatus } from "../../../lib/executions/run-state";
import { apiMessage } from "../../../lib/query/client";
import { workflowKeys } from "../../../lib/query/keys";
import { useApiQuery } from "../../../lib/query/useApi";
import { usePreferences } from "../../../lib/stores/preferences";

export function isActive(result?: PlaygroundResult) {
  return !result || isActiveStatus(result.status);
}

// A reopened run may already be terminal. A fresh dispatch is known to be
// queued before the first status response.
export function cancellableRunId(
  id: string | null,
  submitted: boolean,
  result?: PlaygroundResult,
) {
  if (!id) return undefined;
  return (result ? isActive(result) : submitted) ? id : undefined;
}

// Ignore late responses when the tracked run changes or the user starts a preview.
export function useRun(initial?: string | null) {
  const [target, setTarget] = useState(() => ({
    started: Date.now(),
    id: initial ?? null,
    uncertain: !!initial,
    submitted: false,
  }));
  const { id: runId, uncertain } = target;
  const [preview, setResult] = useState<PlaygroundResult>();
  const [previewError, setError] = useState("");
  const query = useApiQuery(
    workflowKeys.result(runId),
    () => runResult(runId ?? ""),
    {
      enabled: !!runId,
      gcTime: 0,
      refetchIntervalInBackground: true,
      refetchInterval: ({ state }) => {
        if (state.error || !isActive(state.data)) return false;
        if (state.data?.wait)
          return Math.min(
            15000,
            Math.max(1100, Date.parse(state.data.wait.resumeAt) - Date.now()),
          );
        return typeof document !== "undefined" &&
          !document.hidden &&
          Date.now() - target.started < 5000
          ? 120
          : 1100;
      },
    },
  );
  const result = runId ? query.data : preview;
  const notified = useRef("");
  const notices = usePreferences((s) => s.notices);
  useEffect(() => {
    if (
      !runId ||
      !target.submitted ||
      !result ||
      isActive(result) ||
      notified.current === runId
    )
      return;
    notified.current = runId;
    if (
      notices === "all" ||
      (notices === "failures" && result.status === "failed")
    )
      toast(`Run ${runId.slice(0, 8)} · ${result.status}`);
  }, [runId, target.submitted, result, notices]);
  const error = query.error
    ? apiMessage(query.error, "Could not check this run. Refresh its status.")
    : previewError;
  function track(id: string | null, deliveryUncertain = false) {
    if (id && id === runId) void query.refetch();
    setTarget({
      started: Date.now(),
      id,
      uncertain: deliveryUncertain,
      submitted: !!id,
    });
    setResult(undefined);
    setError("");
  }
  return {
    runId,
    result,
    error,
    setResult,
    setError,
    track,
    active: !!runId && isActive(result),
    activeRunId: cancellableRunId(runId, target.submitted, result),
    uncertain: uncertain && result?.status === "queued",
    refresh: () => {
      if (runId) void query.refetch();
    },
  };
}
