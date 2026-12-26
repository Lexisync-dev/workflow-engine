import { hasRequestBody, httpMethods } from "@workflow/node-definitions";
import { Label, NativeSelect, NativeSelectOption } from "@workflow/ui";
import Link from "next/link";
import { useApiQuery } from "../../../lib/api/useApi";
import { listCredentials } from "../../credentials/actions";
import { listHttpTargets } from "../actions";
import s from "../builder.module.css";

type Settings = Record<string, string>;

export function HttpSettings({
  config,
  change,
}: {
  config: Settings;
  change: (config: Settings) => void;
}) {
  const policy = useApiQuery(["http-targets"], listHttpTargets);
  const vault = useApiQuery(["credentials"], listCredentials);
  const targets = policy.data?.targets ?? [];
  const endpoints = targets.filter((t) => t.method === config.method);
  const urls = [...new Set(endpoints.map((t) => t.url))];
  const choices = endpoints.filter((t) => t.url === config.url);
  const anonymous = choices.some((t) => !t.kind);
  const available = vault.data?.enabled
    ? vault.data.credentials.filter(
        (c) =>
          !c.revokedAt &&
          choices.some((t) => t.credentialId === c.id && t.kind === c.kind),
      )
    : [];
  const selected = choices.find((t) => t.credentialId === config.credentialId);
  function status() {
    if (policy.isError || vault.isError) return "Could not load HTTP settings.";
    if (policy.isPending || vault.isPending) return "Loading HTTP settings…";
    if (!targets.length)
      return "No endpoints configured. Set WORKFLOW_HTTP_TARGETS on the API and worker.";
    if (!urls.length) return "No approved endpoints for this method.";
    if (!config.url) return null;
    if (!choices.length) return "Select an approved endpoint.";
    if (
      !selected ||
      (selected.kind && !available.some((c) => c.id === config.credentialId))
    )
      return "Choose an active credential approved for this endpoint.";
    return selected.response === "json"
      ? "Returns status and JSON body."
      : "Returns status only.";
  }
  return (
    <>
      <div className={s.field}>
        <Label htmlFor="setting-method">Method</Label>
        <NativeSelect
          id="setting-method"
          value={config.method}
          onChange={(event) => {
            const method = event.target.value;
            change({
              ...config,
              method,
              url: "",
              credentialId: "",
              ...(!hasRequestBody(method)
                ? { valueMode: "fixed", value: "" }
                : !hasRequestBody(config.method)
                  ? { value: "{}", valueMode: "fixed" }
                  : {}),
            });
          }}
        >
          {Object.keys(httpMethods).map((method) => (
            <NativeSelectOption key={method}>{method}</NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <div className={s.field}>
        <Label htmlFor="setting-url">Endpoint</Label>
        <NativeSelect
          id="setting-url"
          className="w-full"
          value={config.url}
          onChange={(e) =>
            change({ ...config, url: e.target.value, credentialId: "" })
          }
        >
          <NativeSelectOption value="">Choose endpoint</NativeSelectOption>
          {config.url && !urls.includes(config.url) && (
            <NativeSelectOption disabled value={config.url}>
              Unavailable endpoint
            </NativeSelectOption>
          )}
          {urls.map((url) => (
            <NativeSelectOption key={url} value={url}>
              {url}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {config.url && <small className="break-all">{config.url}</small>}
      </div>
      <div className={s.field}>
        <Label htmlFor="setting-credentialId">Credential</Label>
        <NativeSelect
          id="setting-credentialId"
          className="w-full"
          disabled={!choices.length}
          value={config.credentialId}
          onChange={(e) => change({ ...config, credentialId: e.target.value })}
        >
          <NativeSelectOption value="">
            {anonymous ? "None" : "Choose credential"}
          </NativeSelectOption>
          {config.credentialId &&
            !available.some((c) => c.id === config.credentialId) && (
              <NativeSelectOption disabled value={config.credentialId}>
                Unavailable credential
              </NativeSelectOption>
            )}
          {available.map((c) => (
            <NativeSelectOption key={c.id} value={c.id}>
              {c.name} · {c.kind === "bearer" ? "Bearer" : "API key"}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Link
          href="/credentials"
          target="_blank"
          rel="noopener"
          className="text-xs underline"
        >
          Manage credentials
        </Link>
      </div>
      <p role="status" className={s.hint}>
        {status()}
      </p>
    </>
  );
}
