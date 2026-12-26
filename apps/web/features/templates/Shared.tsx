import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  toast,
} from "@workflow/ui";
import { useState } from "react";
import { useApiMutation, useApiQuery } from "../../lib/api/useApi";
import {
  listTemplates,
  removeTemplate,
  templateSnapshot,
} from "../workflow-builder/actions";
import { Form } from "../workflows/ImportWorkflow";
import { parseTransfer } from "../workflows/transfer";
export function Shared({ search }: { search: string }) {
  const list = useApiQuery(["templates"], listTemplates);
  const remove = useApiMutation(removeTemplate, [["templates"]]);
  const [id, open] = useState("");
  const rows = list.data?.filter((t) =>
    [t.name, t.category]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  if (list.error)
    return (
      <Button onClick={() => void list.refetch()}>
        Retry workspace templates
      </Button>
    );
  if (!rows?.length) return null;
  return (
    <section className="border-b py-4">
      <h2 className="font-medium">Workspace templates</h2>
      {rows.map((t) => (
        <div key={t.id} className="flex flex-wrap items-center gap-2 py-3">
          <div className="mr-auto">
            {t.name}
            <p className="text-xs text-muted-foreground">
              {t.category} · {t.nodes} nodes · {t.credentials} credential
              bindings
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            disabled={remove.isPending}
            onClick={() => {
              if (
                window.confirm(
                  `Remove “${t.name}” from workspace templates? Existing copies stay intact.`,
                )
              )
                remove.mutate([t.id], {
                  onError: () => toast.error("Could not remove template."),
                });
            }}
          >
            Remove
          </Button>
          <Button variant="outline" onClick={() => open(t.id)}>
            Preview and use
          </Button>
        </div>
      ))}
      <Dialog
        open={!!id}
        onOpenChange={(v) => {
          if (!v) open("");
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-auto">
          <DialogTitle>Configure draft</DialogTitle>
          <DialogDescription>
            Review the steps and map credentials. Reconnect error trigger
            sources before publication.
          </DialogDescription>
          {id && <Copy id={id} />}
        </DialogContent>
      </Dialog>
    </section>
  );
}
function Copy({ id }: { id: string }) {
  const query = useApiQuery(["template", id], () => templateSnapshot(id), {
    gcTime: 0,
    select: (value) => parseTransfer(JSON.stringify(value)),
  });
  if (!query.data)
    return (
      <p role="status">
        {query.error ? "Template unavailable or incompatible." : "Loading…"}
      </p>
    );
  return (
    <>
      <ol className="list-inside list-decimal text-sm">
        {query.data.draft.nodes.map((n) => (
          <li key={n.id}>
            {n.label} · {n.kind}
          </li>
        ))}
      </ol>
      <Form initial={query.data} />
    </>
  );
}
