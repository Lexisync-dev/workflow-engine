import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@workflow/ui";
import { createContext, useEffect, useRef, useState } from "react";
import { useApiMutation } from "../../lib/api/useApi";
import { releaseBreakpoint } from "./actions";
import { workflowKeys } from "./query-keys";
import { useBuilderStore } from "./useBuilderStore";
export const DebugContext = createContext<{
  marks: string[];
  paused?: string;
  toggle: (id: string) => void;
} | null>(null);
export function Breakpoints({
  close,
  start,
  initial = [],
}: {
  close: () => void;
  start: (ids: string[]) => void;
  initial?: string[];
}) {
  const nodes = useBuilderStore((s) => s.nodes);
  const [ids, set] = useState(() =>
    initial.filter((id) =>
      nodes.some((n) => n.id === id && n.data.kind !== "wait"),
    ),
  );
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
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (
        !e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.repeat ||
        e.defaultPrevented ||
        e.isComposing ||
        !bar.current?.getClientRects().length
      )
        return;
      if (
        e.target instanceof Element &&
        e.target.closest("input,textarea,select,[contenteditable]")
      )
        return;
      if (e.code === "F10" || e.code === "F5") {
        e.preventDefault();
        bar.current
          .querySelector<HTMLButtonElement>(
            e.code === "F10" ? "[data-step]" : "[data-resume]",
          )
          ?.click();
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, []);
  const disabled = release.isPending || release.isSuccess;
  return (
    <div
      ref={bar}
      className="flex flex-wrap items-center gap-2 border-b py-2 text-sm"
    >
      <strong className="mr-auto">Paused before {nodeKey}</strong>
      <Button
        size="sm"
        variant="outline"
        data-step
        disabled={disabled}
        title="Step to next operation · Alt+F10"
        onClick={() => release.mutate([id, nodeKey, true])}
      >
        Step over
      </Button>
      <Button
        size="sm"
        data-resume
        disabled={disabled}
        title="Continue · Alt+F5"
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
