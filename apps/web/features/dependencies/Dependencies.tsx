"use client";
import { Button, Input } from "@workflow/ui";
import Link from "next/link";
import { useState } from "react";
import { WorkspaceShell } from "../../components/WorkspaceShell";
import { useApiQuery } from "../../lib/api/useApi";
import { dependencies } from "../workflow-builder/actions";
export default function Dependencies() {
  const q = useApiQuery(["dependencies"], dependencies, {
    refetchOnMount: "always",
  });
  const [search, filter] = useState("");
  const [broken, only] = useState(false);
  const [impact, select] = useState("");
  const rows = q.data ?? [];
  const visible = rows.filter(
    (r) =>
      (!impact ||
        [r.credentialId, r.sourceId, r.workflowId].includes(impact)) &&
      (!broken || r.broken) &&
      [r.workflow, r.node, r.source, r.credential, r.kind]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  function trace(id: string) {
    filter("");
    only(false);
    select(id);
  }
  return (
    <WorkspaceShell page="Dependencies">
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-3xl font-medium">Dependencies</h1>
        <Button
          variant="outline"
          disabled={q.isFetching}
          onClick={() => void q.refetch()}
        >
          Refresh
        </Button>
      </header>
      <p className="mb-4 text-sm text-muted-foreground">
        Latest and active versions. Select a workflow or credential to see what
        a change could affect.
      </p>
      <div className="flex flex-wrap items-center gap-4 border-b pb-4 text-sm">
        <Input
          className="max-w-sm"
          type="search"
          aria-label="Search dependencies"
          placeholder="Workflow, node, credential…"
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
        <label>
          <input
            type="checkbox"
            checked={broken}
            onChange={() => only(!broken)}
          />{" "}
          Broken only ({rows.filter((r) => r.broken).length})
        </label>
        {impact && (
          <Button size="sm" variant="secondary" onClick={() => trace("")}>
            Clear impact filter
          </Button>
        )}
      </div>
      {q.error ? (
        <p role="alert">Could not load dependencies. Refresh to retry.</p>
      ) : q.isPending ? (
        <p role="status">Loading dependencies…</p>
      ) : (
        <>
          <p className="py-3 text-xs text-muted-foreground" role="status">
            {visible.length} references across{" "}
            {new Set(visible.map((r) => r.workflowId)).size} workflows
          </p>
          {visible.map((r) => (
            <article
              key={JSON.stringify([r.workflowId, r.version, r.node])}
              className="grid items-center gap-2 border-b py-4 text-sm sm:grid-cols-[1fr_auto_1fr_auto]"
            >
              <div className="min-w-0">
                <button
                  type="button"
                  className="max-w-full truncate font-medium hover:underline"
                  onClick={() => trace(r.workflowId)}
                >
                  {r.workflow}
                </button>
                <p className="text-xs text-muted-foreground">
                  v{r.version} {r.active ? "· Active" : ""} · {r.node}
                </p>
              </div>
              <span className="text-xs text-muted-foreground">uses →</span>
              <div>
                {r.sourceId || r.credentialId ? (
                  <button
                    type="button"
                    className="text-left underline underline-offset-4"
                    onClick={() => trace(r.sourceId ?? r.credentialId ?? "")}
                  >
                    {r.source ?? r.credential}
                  </button>
                ) : null}
                <p className="text-xs text-muted-foreground">{r.kind}</p>
                {r.broken && (
                  <strong className="text-destructive">
                    Missing or unavailable reference
                  </strong>
                )}
              </div>
              <Link
                className="underline"
                href={`/builder?workflow=${r.workflowId}`}
              >
                Open workflow
              </Link>
            </article>
          ))}
        </>
      )}
    </WorkspaceShell>
  );
}
