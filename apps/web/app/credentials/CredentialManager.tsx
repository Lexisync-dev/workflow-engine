"use client";
import type { CredentialMetadata } from "@workflow/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  NativeSelect,
  NativeSelectOption,
} from "@workflow/ui";
import { KeyRound, Plus, RefreshCw } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useApiQuery } from "../../lib/api/useApi";
import { listCredentials, revokeCredential, saveCredential } from "./actions";

type Edit =
  { mode: "add" } | { mode: "replace" | "revoke"; row: CredentialMetadata };
const titles = {
  add: "Add credential",
  replace: "Replace secret",
  revoke: "Revoke credential",
};
const kinds = {
  apiKey: "API key",
  bearer: "Bearer token",
  webhook: "Webhook secret",
};

export function CredentialManager() {
  const query = useApiQuery(["credentials"], listCredentials);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function close() {
    setEdit(null);
    setError("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!edit || busy) return;
    const data = new FormData(event.currentTarget);
    // Keep secret values out of React state and the query/mutation cache.
    const input = event.currentTarget.elements.namedItem("secret");
    if (input instanceof HTMLInputElement) input.value = "";
    setBusy(true);
    setError("");
    try {
      const result =
        edit.mode === "revoke"
          ? await revokeCredential(edit.row.id, edit.row.revision)
          : edit.mode === "replace"
            ? await saveCredential(edit.row.id, {
                revision: edit.row.revision,
                secret: data.get("secret"),
              })
            : await saveCredential(null, Object.fromEntries(data));
      if ("error" in result) setError(result.error);
      else close();
    } catch {
      setError("Could not confirm the change. Refresh before trying again.");
    } finally {
      setBusy(false);
      void query.refetch();
    }
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium tracking-tight">Credentials</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Manage workspace keys and tokens. Saved secrets cannot be displayed.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Refresh credentials"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw />
          </Button>
          <Button
            disabled={!query.data?.enabled}
            onClick={() => setEdit({ mode: "add" })}
          >
            <Plus />
            Add credential
          </Button>
        </div>
      </div>
      {query.isPending && <p role="status">Loading credentials…</p>}
      {query.error && <p role="alert">{query.error.message}</p>}
      {query.data && !query.data.enabled && (
        <p className="mb-4 rounded-xl bg-muted p-4 text-sm" role="status">
          Credential storage is disabled. Configure WORKFLOW_CREDENTIAL_KEYS on
          the API and worker to add or replace secrets.
        </p>
      )}
      {query.data && (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {!query.data.credentials.length && (
            <li className="flex flex-col items-center gap-3 py-14 text-sm text-muted-foreground">
              <KeyRound size={28} />
              No credentials yet
            </li>
          )}
          {query.data.credentials.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center gap-3 px-5 py-4"
            >
              <KeyRound size={18} className="text-muted-foreground" />
              <div className="min-w-0 flex-1 basis-40">
                <h2 className="break-all font-medium">{row.name}</h2>
                <p className="text-sm text-muted-foreground">
                  {kinds[row.kind]} · Revision {row.revision} · Updated{" "}
                  {new Date(row.updatedAt).toLocaleDateString()}
                </p>
                <code
                  className="block select-all break-all text-xs text-muted-foreground"
                  title="Credential ID for HTTP target configuration"
                >
                  {row.id}
                </code>
              </div>
              {row.revokedAt ? (
                <span className="rounded-full bg-muted px-3 py-1 text-xs">
                  Revoked
                </span>
              ) : (
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!query.data?.enabled}
                    onClick={() => setEdit({ mode: "replace", row })}
                  >
                    Replace secret
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => setEdit({ mode: "revoke", row })}
                  >
                    Revoke
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Dialog
        open={Boolean(edit)}
        onOpenChange={(open) => {
          if (!open && !busy) close();
        }}
      >
        {edit && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{titles[edit.mode]}</DialogTitle>
              <DialogDescription className="break-words">
                {edit.mode === "add"
                  ? "Choose a recognizable name. Keep sensitive information out of the name."
                  : edit.mode === "replace"
                    ? `Future uses of ${edit.row.name} will use the new secret.`
                    : `This permanently removes the stored secret for ${edit.row.name}. Workflows using it will lose access.`}
              </DialogDescription>
            </DialogHeader>
            <form method="post" className="grid gap-4" onSubmit={submit}>
              {edit.mode === "add" && (
                <>
                  <div className="grid gap-2">
                    <Label htmlFor="name">Name</Label>
                    <Input
                      name="name"
                      id="name"
                      required
                      maxLength={80}
                      placeholder="Inventory service"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="kind">Type</Label>
                    <NativeSelect id="kind" name="kind">
                      {Object.entries(kinds).map(([value, label]) => (
                        <NativeSelectOption value={value} key={value}>
                          {label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </div>
                </>
              )}
              {edit.mode !== "revoke" && (
                <div className="grid gap-2">
                  <Label htmlFor="secret">Secret</Label>
                  <small className="text-muted-foreground">
                    For webhooks, use a dedicated random secret of at least 32
                    characters.
                  </small>
                  <Input
                    type="password"
                    name="secret"
                    id="secret"
                    autoComplete="new-password"
                    required
                    maxLength={4096}
                    pattern="[!-~]+"
                    title="Use printable ASCII characters without spaces."
                  />
                </div>
              )}
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={close}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={busy}
                  variant={edit.mode === "revoke" ? "destructive" : "default"}
                >
                  {busy ? "Saving…" : titles[edit.mode]}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
