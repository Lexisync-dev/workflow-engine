"use client";
import { Button, Input } from "@workflow/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { WorkspaceShell } from "../../components/WorkspaceShell";
import { apiMessage } from "../../lib/api/query";
import { useApiMutation } from "../../lib/api/useApi";
import { saveWorkflow, testWorkflow } from "../workflow-builder/actions";
import { JsonBlock } from "../workflow-builder/data-viewer/JsonBlock";
import {
  type Draft,
  serialize,
  toDraft,
} from "../workflow-builder/model/graph";
import { Glyph } from "../workflow-builder/nodes/NodeGlyph";
import { workflowKeys } from "../workflow-builder/query-keys";
import { templates } from "./catalog";
import { Shared } from "./Shared";

export default function Gallery() {
  const [search, set] = useState("");
  const matches = templates.filter((t) => {
    const draft = t.create();
    return [draft.name, t.description, ...draft.nodes.map((n) => n.data.kind)]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  });
  return (
    <WorkspaceShell page="Templates">
      <header className="flex flex-wrap items-center gap-4 border-b pb-5">
        <h1 className="mr-auto text-3xl font-medium tracking-tight">
          Templates
        </h1>
        <Input
          className="max-w-xs"
          type="search"
          placeholder="Search by task or node"
          aria-label="Search templates"
          value={search}
          onChange={(e) => set(e.target.value)}
        />
      </header>
      <Shared search={search} />
      {!matches.length && (
        <p className="py-6">
          No matching built-in templates.{" "}
          <Button variant="ghost" onClick={() => set("")}>
            Clear search
          </Button>
        </p>
      )}
      {matches.map((t) => (
        <Template
          key={t.create().name}
          draft={t.create()}
          description={t.description}
        />
      ))}
    </WorkspaceShell>
  );
}
function Template({
  draft,
  description,
}: {
  draft: Draft;
  description: string;
}) {
  const save = useApiMutation(saveWorkflow, [workflowKeys.list]);
  const preview = useApiMutation(testWorkflow);
  const router = useRouter();
  return (
    <article className="space-y-3 border-b py-6 text-sm [--line:var(--border)]">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h2 className="text-lg font-medium">{draft.name}</h2>
          <p className="text-muted-foreground">{description}</p>
        </div>
        <Button
          variant="outline"
          disabled={preview.isPending}
          onClick={() => preview.mutate([serialize(draft)])}
        >
          {preview.isPending ? "Testing…" : "Test sample"}
        </Button>
        <Button
          disabled={save.isPending}
          onClick={() =>
            save.mutate([toDraft(draft)], {
              onSuccess: (w) => router.push(`/builder?workflow=${w.id}`),
            })
          }
        >
          Use template
        </Button>
      </div>
      <details>
        <summary className="cursor-pointer">
          {draft.nodes.length} nodes · {draft.edges.length} connections
        </summary>
        <ol className="my-3 grid gap-2 sm:grid-cols-2">
          {draft.nodes.map((n) => (
            <li key={n.id} className="flex items-center gap-2">
              <Glyph kind={n.data.kind} />
              {n.data.label}
              <small className="text-muted-foreground">
                {draft.edges
                  .filter((e) => e.source === n.id)
                  .map((e) => `${e.sourceHandle} → ${e.target}`)
                  .join(" · ")}
              </small>
            </li>
          ))}
        </ol>
        <JsonBlock
          value={JSON.parse(draft.nodes[0].data.config.json)}
          label="sample input"
        />
      </details>
      {(save.error || preview.error) && (
        <p role="alert">
          {apiMessage(
            save.error ?? preview.error,
            "Request failed. Try again.",
          )}
        </p>
      )}
      {preview.data && (
        <div>
          <strong>Sample · {preview.data.status}</strong>
          <JsonBlock
            value={preview.data.errorMessage ?? preview.data.output}
            label="sample output"
          />
        </div>
      )}
    </article>
  );
}
