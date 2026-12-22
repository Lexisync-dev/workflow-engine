"use client";

import { Button } from "@workflow/ui";
import Link from "next/link";
import { useState } from "react";
import { apiMessage } from "../../lib/api/query";
import { useApiQuery } from "../../lib/api/useApi";
import { versionHistory, versionSnapshot } from "../builder/actions";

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
              onClick={() => select(v.id)}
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
