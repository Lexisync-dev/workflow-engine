import { useQueryClient } from "@tanstack/react-query";
import type { WorkspaceRun } from "@workflow/contracts";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  toast,
} from "@workflow/ui";
import { useState } from "react";
import { apiMessage } from "../../lib/api/query";
import { useApiMutation, useApiQuery } from "../../lib/api/useApi";
import {
  cancelRun,
  inspectRun,
  rerunWorkflow,
  retryDelivery,
  retryFailedRun,
} from "../workflow-builder/actions";
import { RunInspector } from "../workflow-builder/execution-panel/RunHistory";
import { isActiveStatus } from "../workflow-builder/execution-panel/run-state";
import { workflowKeys } from "../workflow-builder/query-keys";
import { Playback } from "./Playback";

export function ExecutionDetails({
  run,
  close,
}: {
  run: WorkspaceRun;
  close: () => void;
}) {
  const [id, select] = useState(run.id);
  const workflow = run.workflowId;
  const client = useQueryClient();
  const detail = useApiQuery(
    workflowKeys.detail(workflow, id),
    () => inspectRun(workflow, id),
    {
      gcTime: 0,
      refetchInterval: (q) =>
        isActiveStatus(q.state.data?.status) ? 2000 : false,
    },
  );
  const cancel = useApiMutation(cancelRun);
  const retry = useApiMutation(retryFailedRun);
  const rerun = useApiMutation(rerunWorkflow);
  const delivery = useApiMutation(retryDelivery);
  const pending = cancel.isPending
    ? "cancel"
    : rerun.isPending
      ? "rerun"
      : retry.isPending || delivery.isPending
        ? "retry"
        : null;
  async function submit(action: "cancel" | "retry" | "rerun", input?: string) {
    const current = detail.data;
    if (!current || pending || current.id !== id) return;
    try {
      if (action === "cancel") {
        await cancel.mutateAsync([workflow, id]);
        toast.success("Run cancelled");
      } else {
        const result =
          action === "rerun"
            ? await rerun.mutateAsync([workflow, id, input])
            : current.status === "queued"
              ? await delivery.mutateAsync([id])
              : await retry.mutateAsync([workflow, id]);
        if (!result.dispatched)
          toast.warning("Run queued. Check delivery before retrying.");
        select(result.runId);
      }
    } catch (error) {
      toast.error(
        apiMessage(
          error,
          "Could not confirm this action. Check run status before trying again.",
        ),
      );
    } finally {
      void client.invalidateQueries({ queryKey: ["workspace-runs"] });
      void client.invalidateQueries({
        queryKey: workflowKeys.history(workflow),
      });
      void detail.refetch();
    }
  }
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <SheetContent
        className="w-full overflow-y-auto p-4 sm:max-w-3xl [--line:var(--border)]"
        showCloseButton={!pending}
      >
        <SheetTitle className="truncate pr-10">{run.workflowName}</SheetTitle>
        <SheetDescription>Execution details</SheetDescription>
        {detail.isPending && <p role="status">Loading execution…</p>}
        {detail.error && (
          <p role="alert">
            {apiMessage(detail.error, "Could not refresh this execution.")}
          </p>
        )}
        {detail.data && (
          <div>
            {!isActiveStatus(detail.data.status) && (
              <Playback key={`play-${id}`} run={run} detail={detail.data} />
            )}
            <RunInspector
              key={id}
              run={detail.data}
              pending={pending}
              onCancel={() => void submit("cancel")}
              onDispatch={(_, action, text) => void submit(action, text)}
            />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
