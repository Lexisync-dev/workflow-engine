"use client";

import { Button, NativeSelect, NativeSelectOption } from "@workflow/ui";
import Link from "next/link";
import { useState } from "react";
import { apiMessage } from "../../lib/api/query";
import { useApiMutation, useApiQuery } from "../../lib/api/useApi";
import {
  saveWorkflow,
  versionHistory,
  versionSnapshot,
} from "../workflow-builder/actions";
import { Changes } from "./Changes";
import { restoreDraft } from "./restore";

export function VersionHistory({ workflowId }: { workflowId: string }) {
  const [selection, select] = useState("");
  const history = useApiQuery(["versions", workflowId], () =>
    versionHistory(workflowId),
  );
  const current = history.data?.current;
  const selected = selection || current?.versionId || "";
  const snapshot = useApiQuery(
    ["version", workflowId, selected, current?.revision],
    () => versionSnapshot(workflowId, selected),
    { enabled: !!selected, gcTime: 0 },
  );
  const restore = useApiMutation(saveWorkflow, [
    ["workflows"],
    ["versions", workflowId],
  ]);
  const [base, setBase] = useState("");
  const compare = useApiQuery(
    ["version", workflowId, base, current?.revision],
    () => versionSnapshot(workflowId, base),
    { enabled: !!base, gcTime: 0 },
  );
  const data = snapshot.data;
  if (history.error)
    return (
      <p role="alert">
        {apiMessage(history.error, "Could not load version history.")}
      </p>
    );
  if (!current) return <p role="status">Loading versions…</p>;
  return (
    <>
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <div className="mr-auto min-w-0">
          <p className="text-sm text-muted-foreground">Version history</p>
          <h1 className="truncate text-2xl font-medium">{current.name}</h1>
        </div>
        <Button asChild variant="outline">
          <Link href={`/builder?workflow=${workflowId}`}>Open builder</Link>
        </Button>
      </header>
      <div className="grid gap-5 md:grid-cols-[240px_minmax(0,1fr)]">
        <nav
          aria-label="Workflow versions"
          className="flex gap-1 overflow-auto md:max-h-[70dvh] md:flex-col"
        >
          {history.data?.versions.map((v) => (
            <button
              type="button"
              key={v.id}
              aria-current={selected === v.id}
              disabled={restore.isPending}
              onClick={() => {
                restore.reset();
                setBase("");
                select(v.id);
              }}
              className="shrink-0 rounded-lg p-3 text-left text-sm hover:bg-muted aria-current:bg-secondary"
            >
              v{v.versionNo} · {v.publishedAt ? "Published" : "Draft"}
              <span className="block text-xs text-muted-foreground">
                {new Date(v.publishedAt ?? v.createdAt).toLocaleString()}
              </span>
            </button>
          ))}
        </nav>
        <section className="rounded-xl border bg-card p-5">
          {snapshot.isPending && <p role="status">Loading snapshot…</p>}
          {snapshot.error && (
            <p role="alert">
              {apiMessage(snapshot.error, "Could not load snapshot.")}
            </p>
          )}
          {data && (
            <>
              <h2 className="font-medium">Version {data.versionNo}</h2>
              <p className="mb-5 text-sm text-muted-foreground">
                {data.nodes.length} nodes · {data.edges.length} connections ·{" "}
                {data.annotations?.length ?? 0} annotations
              </p>
              {data.published &&
                (current.revision !== data.revision ? (
                  <p role="alert">
                    Workflow changed. Reload this page before restoring.
                  </p>
                ) : (
                  <Button
                    size="sm"
                    className="mb-4"
                    disabled={restore.isPending || restore.isSuccess}
                    onClick={() => {
                      const message = current.published
                        ? "Create a new draft"
                        : "Replace the current unpublished draft";
                      if (
                        !window.confirm(
                          `${message} with version ${data.versionNo}? Published versions will stay unchanged.`,
                        )
                      )
                        return;
                      restore.mutate(
                        [
                          restoreDraft(current, data),
                          { id: current.id, revision: current.revision },
                        ],
                        {
                          onSuccess: () =>
                            window.location.assign(
                              `/builder?workflow=${current.id}`,
                            ),
                        },
                      );
                    }}
                  >
                    {restore.isPending ? "Restoring…" : "Restore as draft"}
                  </Button>
                ))}
              {restore.error && (
                <p role="alert">
                  {apiMessage(
                    restore.error,
                    "Could not restore this version. Reload to check your draft.",
                  )}
                </p>
              )}
              <div className="my-4">
                <NativeSelect
                  aria-label="Compare against"
                  value={base}
                  onChange={(e) => setBase(e.target.value)}
                >
                  <NativeSelectOption value="">
                    Compare against…
                  </NativeSelectOption>
                  {history.data?.versions
                    .filter((v) => v.id !== selected)
                    .map((v) => (
                      <NativeSelectOption key={v.id} value={v.id}>
                        Version {v.versionNo}
                      </NativeSelectOption>
                    ))}
                </NativeSelect>
                {base &&
                  (compare.data ? (
                    <>
                      <h3 className="mt-4 text-sm font-medium">
                        Changes from v{compare.data.versionNo} to v
                        {data.versionNo}
                      </h3>
                      <Changes before={compare.data} after={data} />
                    </>
                  ) : (
                    <p>
                      {compare.error
                        ? "Could not load comparison."
                        : "Loading comparison…"}
                    </p>
                  ))}
              </div>
              <ul className="divide-y">
                {data.nodes.map((n) => (
                  <li
                    key={n.id}
                    className="flex justify-between gap-2 py-2 text-sm"
                  >
                    <span className="truncate">{n.label || n.id}</span>
                    <span className="text-muted-foreground">{n.kind}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </>
  );
}
