import type { PlaygroundResult } from "@workflow/contracts";
import { useEffect, useState } from "react";
import { runStatus } from "../actions";

export function useExecution(runId: string | null) {
  const [snapshot, setSnapshot] = useState<{
    id: string;
    result: PlaygroundResult;
  } | null>(null);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    setOffline(false);
    if (!runId) return;
    async function poll(id: string) {
      const next = await runStatus(id).catch(() => ({ error: "offline" }));
      if (cancelled) return;
      setOffline("error" in next);
      if (!("error" in next)) {
        setSnapshot({ id, result: next });
        if (!["queued", "running"].includes(next.status)) return;
      }
      timer = setTimeout(() => void poll(id), "error" in next ? 4000 : 1200);
    }
    void poll(runId);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [runId]);
  const result = snapshot?.id === runId ? snapshot.result : null;
  const pending =
    !!runId && (!result || ["queued", "running"].includes(result.status));
  return { result, pending, offline };
}
