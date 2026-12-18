import type { PlaygroundResult } from "@workflow/contracts";
import { useEffect, useState } from "react";
import { runResult } from "./actions";

export function isActive(result?: PlaygroundResult) {
  return !result || result.status === "queued" || result.status === "running";
}

// Poll one persisted run at a time. Ignore late responses after edits or a switch to preview.
export function useRun(initial?: string | null) {
  const [target, setTarget] = useState({
    id: initial ?? null,
    uncertain: !!initial,
  });
  const { id: runId, uncertain } = target;
  const [result, setResult] = useState<PlaygroundResult>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!target.id) return;
    let stopped = false;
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
        if (isActive(response)) timer = setTimeout(() => void poll(id), 1100);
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
    setTarget({ id, uncertain: deliveryUncertain });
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
    uncertain: uncertain && result?.status === "queued",
    refresh: () => track(runId, uncertain),
  };
}
