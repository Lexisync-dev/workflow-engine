import type { PlaygroundResult } from "@workflow/contracts";
import { useEffect, useState } from "react";
import { runResult } from "./actions";

export function isActive(result?: PlaygroundResult) {
  return !result || result.status === "queued" || result.status === "running";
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
  const [target, setTarget] = useState({
    id: initial ?? null,
    uncertain: !!initial,
    submitted: false,
  });
  const { id: runId, uncertain } = target;
  const [result, setResult] = useState<PlaygroundResult>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!target.id) return;
    let stopped = false;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    async function poll(id: string) {
      try {
        const response = await runResult(id);
        if (stopped) return;
        if ("error" in response) {
          setError(response.error);
          return;
        }
        setError("");
        setResult(response);
        if (isActive(response)) {
          // Sample short runs more frequently. Never overlap requests or
          // keep polling at interactive speed in background tabs.
          const fast = !document.hidden && Date.now() - started < 5000;
          timer = setTimeout(() => void poll(id), fast ? 120 : 1100);
        }
      } catch {
        if (!stopped) setError("Could not check this run. Refresh its status.");
      }
    }
    void poll(target.id);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [target]);

  function track(id: string | null, deliveryUncertain = false) {
    setTarget({ id, uncertain: deliveryUncertain, submitted: !!id });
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
      setTarget({ ...target, submitted: false });
      setError("");
      setResult(undefined);
    },
  };
}
