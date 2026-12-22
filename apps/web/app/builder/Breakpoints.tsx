import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@workflow/ui";
import { useState } from "react";
import { useApiMutation } from "../../lib/api/useApi";
import { releaseBreakpoint } from "./actions";
import { workflowKeys } from "./query-keys";
import { useBuilderStore } from "./useBuilderStore";
export function Breakpoints({
  close,
  start,
}: {
  close: () => void;
  start: (ids: string[]) => void;
}) {
  const nodes = useBuilderStore((s) => s.nodes);
  const [ids, set] = useState<string[]>([]);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent>
        <DialogTitle>Run with breakpoints</DialogTitle>
        <DialogDescription>
          This starts a real worker run. It pauses before each selected node on
          the active path until continued or cancelled. Wait nodes keep their
          own timers.
        </DialogDescription>
        <div className="max-h-[48dvh] divide-y overflow-auto">
          {nodes
            .filter((n) => n.data.kind !== "wait")
            .map((n) => (
              <label
                className="flex cursor-pointer items-center gap-3 py-2 text-sm"
                key={n.id}
              >
                <input
                  type="checkbox"
                  checked={ids.includes(n.id)}
                  onChange={(e) =>
                    set(
                      e.target.checked
                        ? [...ids, n.id]
                        : ids.filter((id) => id !== n.id),
                    )
                  }
                />
                {n.data.label}
                <code className="ml-auto text-xs text-muted-foreground">
                  {n.id}
                </code>
              </label>
            ))}
        </div>
        <Button disabled={!ids.length} onClick={() => start(ids)}>
          Run with {ids.length} selected
        </Button>
      </DialogContent>
    </Dialog>
  );
}
export function ContinueRun({ id, nodeKey }: { id: string; nodeKey: string }) {
  const release = useApiMutation(releaseBreakpoint, [
    workflowKeys.result(id),
    ["run"],
    ["history"],
    ["workspace-runs"],
  ]);
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      Paused before {nodeKey}
      <Button
        size="sm"
        disabled={release.isPending || release.isSuccess}
        onClick={() => release.mutate([id, nodeKey])}
      >
        {release.isSuccess ? "Resuming…" : "Continue"}
      </Button>
      {release.error && (
        <span role="alert">Could not resume. Refresh run status.</span>
      )}
    </div>
  );
}
