import type { PlaygroundVersion, TriggerAction } from "@workflow/contracts";
import { Button, Label, NativeSelect, NativeSelectOption } from "@workflow/ui";
import { useApiMutation, useApiQuery } from "../../../lib/api/useApi";
import {
  changeErrorTrigger,
  errorTriggerStatus,
  listWorkflows,
} from "../actions";
import s from "../builder.module.css";
import { workflowKeys } from "../query-keys";

export function FailureSource({
  workflowId,
  value,
  change,
}: {
  workflowId?: string;
  value: string;
  change: (id: string) => void;
}) {
  const query = useApiQuery(workflowKeys.list, () => listWorkflows(), {
    gcTime: 0,
  });
  const sources = query.data?.filter((w) => w.id !== workflowId) ?? [];
  return (
    <div className={s.field}>
      <Label htmlFor="failure-source">Source workflow</Label>
      <NativeSelect
        id="failure-source"
        className="w-full"
        value={value}
        onChange={(event) => change(event.target.value)}
      >
        <NativeSelectOption value="">Choose a workflow</NativeSelectOption>
        {value && !sources.some((w) => w.id === value) && (
          <NativeSelectOption value={value}>{value}</NativeSelectOption>
        )}
        {sources.map((w) => (
          <NativeSelectOption key={w.id} value={w.id}>
            {w.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {query.error && <p role="alert">{query.error.message}</p>}
      {query.data && !sources.length && (
        <p className={s.hint}>Save another workflow to monitor its failures.</p>
      )}
    </div>
  );
}
export function ErrorTriggerPanel({
  version,
  saved,
  failure,
}: {
  version: PlaygroundVersion;
  saved: boolean;
  failure: boolean;
}) {
  const key = ["failure", version.id, version.revision];
  const query = useApiQuery(key, () => errorTriggerStatus(version.id), {
    gcTime: 0,
    refetchInterval: failure ? 15000 : false,
  });
  const mutation = useApiMutation(changeErrorTrigger, [key]);
  const state = query.data;
  const sources = useApiQuery(workflowKeys.list, () => listWorkflows(), {
    enabled: !!state?.sourceWorkflowId,
  });
  const name = sources.data?.find(
    (w) => w.id === state?.sourceWorkflowId,
  )?.name;
  if (!failure && !state?.activeVersionId) return null;
  const error = query.error ?? mutation.error;
  function change(action: TriggerAction["action"]) {
    if (state)
      mutation.mutate(
        [
          version.id,
          {
            action,
            revision: version.revision,
            activeVersionId: state.activeVersionId,
          },
        ],
        { onError: () => void query.refetch() },
      );
  }
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
      {state && (
        <>
          <strong className="text-sm">
            {state.activeVersionNo
              ? `Error trigger active · v${state.activeVersionNo}`
              : "Error trigger inactive"}
          </strong>
          {state.sourceWorkflowId && (
            <p className={s.hint}>
              Active source · {name ?? state.sourceWorkflowId}
            </p>
          )}
          {state.activeVersionId && (
            <Button
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => change("deactivate")}
            >
              Deactivate error trigger v{state.activeVersionNo}
            </Button>
          )}
          {failure && state.activeVersionId !== version.versionId && (
            <Button
              disabled={!saved || !version.published || mutation.isPending}
              onClick={() => change("activate")}
            >
              Activate error trigger v{version.versionNo}
            </Button>
          )}
        </>
      )}
    </>
  );
}
