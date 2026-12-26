import type { PlaygroundVersion, WebhookAction } from "@workflow/contracts";
import {
  Button,
  Input,
  Label,
  NativeSelect,
  NativeSelectOption,
  toast,
} from "@workflow/ui";
import { Copy, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useApiMutation, useApiQuery } from "../../../lib/api/useApi";
import { listCredentials } from "../../credentials/actions";
import { changeWebhook, webhookStatus } from "../actions";
import s from "../builder.module.css";

export function WebhookCredential({
  value,
  change,
}: {
  value: string;
  change: (id: string) => void;
}) {
  const vault = useApiQuery(["credentials"], listCredentials, {
    refetchOnWindowFocus: true,
  });
  const options =
    vault.data?.credentials.filter(
      (c) => c.kind === "webhook" && !c.revokedAt,
    ) ?? [];
  return (
    <div className={s.field}>
      <Label htmlFor="hook-secret">Webhook secret</Label>
      <NativeSelect
        id="hook-secret"
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        <NativeSelectOption value="">Choose credential</NativeSelectOption>
        {value && !options.some((c) => c.id === value) && (
          <NativeSelectOption value={value} disabled>
            Unavailable credential
          </NativeSelectOption>
        )}
        {options.map((c) => (
          <NativeSelectOption key={c.id} value={c.id}>
            {c.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {vault.error && <span role="alert">{vault.error.message}</span>}
      {vault.data && !vault.data.enabled && (
        <span>Credential storage is disabled.</span>
      )}
      <Link
        className="text-xs underline"
        href="/credentials"
        target="_blank"
        rel="noopener"
      >
        Manage webhook secrets
      </Link>
    </div>
  );
}

function Endpoint({ label, url }: { label: string; url: string }) {
  return (
    <div className={s.field}>
      <Label htmlFor={label}>{label} URL</Label>
      <div className="flex min-w-0 items-center gap-1">
        <Input
          id={label}
          readOnly
          className="min-w-0 font-mono text-xs"
          value={url}
          onFocus={(e) => e.target.select()}
        />
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`Copy ${label} URL`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              toast.success("URL copied");
            } catch {
              toast.error("Select and copy the URL manually.");
            }
          }}
        >
          <Copy />
        </Button>
      </div>
    </div>
  );
}

export function WebhookPanel({
  version,
  saved,
  webhook,
  onUseSample,
}: {
  version: PlaygroundVersion;
  saved: boolean;
  webhook: boolean;
  onUseSample?: (sample: string) => void;
}) {
  const key = ["webhook", version.id, version.revision];
  const query = useApiQuery(key, () => webhookStatus(version.id), {
    gcTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: (q) =>
      q.state.data?.testUrl ? (q.state.data.sample ? 5000 : 1500) : false,
  });
  const mutation = useApiMutation(changeWebhook, [key]);
  const state = query.data;
  if (!state && !query.error)
    return webhook ? <p role="status">Loading webhook settings…</p> : null;
  if (!webhook && !state?.activeVersionId && !state?.testUrl) return null;
  const locked = mutation.isPending || !state;
  function change(action: WebhookAction["action"]) {
    if (!state) return;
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
      <div className="flex items-center justify-between">
        <strong className="text-sm">
          {state?.activeVersionNo
            ? `Active · v${state.activeVersionNo}`
            : "Inactive"}
        </strong>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Refresh webhook"
          onClick={() => void query.refetch()}
        >
          <RefreshCw />
        </Button>
      </div>
      {(query.error || mutation.error) && (
        <p role="alert" className="text-sm text-destructive">
          {query.error?.message ?? mutation.error?.message}
        </p>
      )}
      {state?.liveUrl && <Endpoint label="Production" url={state.liveUrl} />}
      {state?.activeVersionId && (
        <Button
          variant="outline"
          disabled={locked}
          onClick={() => change("deactivate")}
        >
          Deactivate v{state.activeVersionNo}
        </Button>
      )}
      {webhook && state?.activeVersionId !== version.versionId && (
        <Button
          disabled={locked || !saved || !version.published}
          onClick={() => change("activate")}
        >
          Activate v{version.versionNo}
        </Button>
      )}
      {webhook && (!saved || !version.published) && (
        <p className={s.hint}>
          Save to test. Publish before activating. An earlier active version
          keeps receiving events.
        </p>
      )}
      {webhook && <h4>Test event</h4>}
      {state?.testUrl && <Endpoint label="Test" url={state.testUrl} />}
      {state?.sample ? (
        <div className="grid min-w-0 gap-2">
          <p role="status">Event captured · No run started</p>
          <pre className="max-h-52 overflow-auto rounded-lg bg-muted p-3 text-xs">
            {JSON.stringify(state.sample, null, 2)}
          </pre>
          {onUseSample && (
            <Button
              variant="outline"
              onClick={() => onUseSample(JSON.stringify(state.sample, null, 2))}
            >
              Use for previews
            </Button>
          )}
        </div>
      ) : state?.testUrl && state.expiresAt ? (
        <p role="status" className={s.hint}>
          Listening for one event until{" "}
          {new Date(state.expiresAt).toLocaleTimeString()}. This will not run
          the workflow.
        </p>
      ) : null}
      {webhook && !state?.testUrl && (
        <Button
          variant="outline"
          disabled={!saved || locked}
          onClick={() => change("listen")}
        >
          Listen for test event
        </Button>
      )}
      {state?.testUrl && (
        <Button
          variant="outline"
          disabled={locked}
          onClick={() => change("stop")}
        >
          {state.sample ? "Clear sample" : "Stop listening"}
        </Button>
      )}
    </>
  );
}
