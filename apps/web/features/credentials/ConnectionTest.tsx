import type { CredentialMetadata, HttpTarget } from "@workflow/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@workflow/ui";
import Link from "next/link";
import { useState } from "react";
import { useApiMutation, useApiQuery } from "../../lib/api/useApi";
import {
  executeWorkflow,
  listHttpTargets,
  publishWorkflow,
  runResult,
  saveWorkflow,
} from "../workflow-builder/actions";
import { isActiveStatus } from "../workflow-builder/execution-panel/run-state";
import { workflowKeys } from "../workflow-builder/query-keys";
import { probeDraft } from "./probe";

async function check(row: CredentialMetadata, target: HttpTarget) {
  const draft = await saveWorkflow(probeDraft(row, target));
  if ("error" in draft) return draft;
  const version = await publishWorkflow(draft.id, draft.revision);
  if ("error" in version) return version;
  return executeWorkflow(version.versionId);
}
export function ConnectionTest({ row }: { row: CredentialMetadata }) {
  const [open, set] = useState(false);
  const policy = useApiQuery(["http-targets"], listHttpTargets, {
    enabled: open,
  });
  const probe = useApiMutation(check, [
    workflowKeys.list,
    ["credential-usage"],
  ]);
  const id = probe.data?.runId;
  const result = useApiQuery(["probe", id], () => runResult(id ?? ""), {
    enabled: !!id && open,
    gcTime: 0,
    refetchInterval: (q) =>
      isActiveStatus(q.state.data?.status) ? 1500 : false,
  });
  const choices = policy.data?.targets.filter(
    (t) =>
      t.credentialId === row.id && t.kind === row.kind && t.method === "GET",
  );
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!probe.isPending) set(v);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Test connection
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Test {row.name}</DialogTitle>
        <DialogDescription>
          Each check saves and publishes a manual workflow, then sends one real
          GET through a worker. The workflow and run remain in your library.
          Review the endpoint before sending.
        </DialogDescription>
        {id ? (
          <p role="status">
            Run {id.slice(0, 8)} ·{" "}
            {result.error
              ? "Status unavailable"
              : (result.data?.status ?? "Checking…")}{" "}
            <Link className="underline" href="/executions">
              Inspect execution
            </Link>
          </p>
        ) : policy.error ? (
          <Button onClick={() => void policy.refetch()}>Retry endpoints</Button>
        ) : policy.isPending ? (
          <p>Loading endpoints…</p>
        ) : choices?.length ? (
          choices.map((t) => (
            <Button
              className="h-auto whitespace-normal break-all"
              key={t.url}
              disabled={probe.isPending}
              onClick={() => probe.mutate([row, t])}
            >
              Send GET {t.url}
            </Button>
          ))
        ) : (
          <p>No GET endpoint approved for this credential.</p>
        )}
        {probe.error && (
          <p role="alert">
            Could not confirm the test. Check the library before retrying.
          </p>
        )}
        {id && (
          <Button variant="outline" onClick={() => probe.reset()}>
            Choose endpoint again
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
