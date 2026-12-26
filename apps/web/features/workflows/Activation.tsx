import { useQueryClient } from "@tanstack/react-query";
import type { PlaygroundEntry } from "@workflow/contracts";
import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
  StatusBadge,
} from "@workflow/ui";
import { Radio } from "lucide-react";
import Link from "next/link";
import { useApiQuery } from "../../lib/api/useApi";
import { deliveries, loadWorkflow } from "../workflow-builder/actions";
import { ErrorTriggerPanel } from "../workflow-builder/integrations/ErrorTriggerPanel";
import {
  SchedulePanel,
  Upcoming,
} from "../workflow-builder/integrations/SchedulePanel";
import { WebhookPanel } from "../workflow-builder/integrations/WebhookPanel";
import { workflowKeys } from "../workflow-builder/query-keys";
export function Activation({ entry }: { entry: PlaygroundEntry }) {
  const client = useQueryClient();
  if (!entry.activeVersionNo && (!entry.trigger || entry.trigger === "manual"))
    return null;
  return (
    <Sheet
      onOpenChange={(open) => {
        if (!open)
          void client.invalidateQueries({ queryKey: workflowKeys.list });
      }}
    >
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          title="Manage triggers"
          aria-label={`Manage triggers for ${entry.name}`}
        >
          <Radio />
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto p-5 text-sm sm:max-w-lg">
        <SheetTitle className="pr-6">{entry.name}</SheetTitle>
        <SheetDescription>
          Trigger settings and recent deliveries
        </SheetDescription>
        <Settings id={entry.id} />
      </SheetContent>
    </Sheet>
  );
}
function Settings({ id }: { id: string }) {
  const query = useApiQuery(["activation", id], () => loadWorkflow(id), {
    gcTime: 0,
  });
  const feed = useApiQuery(["deliveries", id], () => deliveries(id), {
    refetchInterval: 15000,
    gcTime: 0,
  });
  const data = query.data;
  if (!data)
    return query.error ? (
      <Button onClick={() => void query.refetch()}>Retry settings</Button>
    ) : (
      <p role="status">Loading settings…</p>
    );
  const schedule = data.nodes.find((n) => n.kind === "schedule");
  const last = feed.data?.[0];
  return (
    <>
      <div className="grid gap-3 rounded-xl border p-4">
        <WebhookPanel
          version={data}
          saved
          webhook={data.nodes.some((n) => n.kind === "webhook")}
        />
        <ErrorTriggerPanel
          version={data}
          saved
          failure={data.nodes.some((n) => n.kind === "errorTrigger")}
        />
        <SchedulePanel version={data} saved schedule={!!schedule} />
        {schedule && (
          <details open>
            <summary className="cursor-pointer">
              Calendar preview · v{data.versionNo} · {schedule.config.timezone}
            </summary>
            <Upcoming config={schedule.config} />
          </details>
        )}
        <Link className="underline" href={`/builder?workflow=${id}`}>
          Edit trigger in builder
        </Link>
      </div>
      <h3 className="font-medium">Latest triggered runs</h3>
      {feed.error ? (
        <Button onClick={() => void feed.refetch()}>
          Retry delivery history
        </Button>
      ) : !last ? (
        <p>{feed.isPending ? "Loading…" : "No recorded deliveries"}</p>
      ) : (
        <>
          <p className="text-muted-foreground">
            Last outcome · {last.status} ·{" "}
            {feed.data?.filter((r) => r.status === "failed").length} failed in
            the last {feed.data?.length} runs
          </p>
          <ol className="divide-y">
            {feed.data?.map((r) => (
              <li
                className="flex items-center justify-between gap-2 py-2"
                key={r.id}
              >
                <div>
                  {r.kind} · v{r.version} · {r.id.slice(0, 8)}
                  <time
                    className="block text-xs text-muted-foreground"
                    dateTime={r.queuedAt}
                  >
                    {new Date(r.queuedAt).toLocaleString()}
                  </time>
                </div>
                <StatusBadge status={r.status} />
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  );
}
