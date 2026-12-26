import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  Input,
  NativeSelect,
  NativeSelectOption,
  toast,
} from "@workflow/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiMessage } from "../../lib/api/query";
import { useApiMutation, useApiQuery } from "../../lib/api/useApi";
import { listCredentials } from "../credentials/actions";
import { listHttpTargets, saveWorkflow } from "../workflow-builder/actions";
import { workflowKeys } from "../workflow-builder/query-keys";
import { parseTransfer, remap } from "./transfer";

export function ImportWorkflow() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">Import JSON</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-auto">
        <DialogTitle>Import workflow</DialogTitle>
        <DialogDescription>
          Create an unpublished copy. Review endpoints before connecting
          credentials. Reconnect error triggers in the builder.
        </DialogDescription>
        <Form />
      </DialogContent>
    </Dialog>
  );
}
export function Form({
  initial,
}: {
  initial?: ReturnType<typeof parseTransfer>;
}) {
  const [file, set] = useState<ReturnType<typeof parseTransfer> | undefined>(
    initial,
  );
  const [choices, pick] = useState(new Map<string, string>());
  const vault = useApiQuery(["credentials"], listCredentials, {
    enabled: !!file?.slots.length,
  });
  const policy = useApiQuery(["http-targets"], listHttpTargets, {
    enabled: !!file?.slots.length,
  });
  const save = useApiMutation(saveWorkflow, [workflowKeys.list]);
  const router = useRouter();
  const [reading, read] = useState(false);
  const slots =
    file?.draft.nodes
      .filter((n) => file.slots.includes(n.id))
      .map((n) => ({
        n,
        options:
          vault.data?.credentials.filter(
            (c) =>
              !c.revokedAt &&
              (n.kind === "webhook"
                ? c.kind === "webhook"
                : policy.data?.targets.some(
                    (t) =>
                      t.method === n.config.method &&
                      t.url === n.config.url &&
                      t.credentialId === c.id &&
                      t.kind === c.kind,
                  )),
          ) ?? [],
      })) ?? [];
  return (
    <>
      {initial ? (
        <>
          <label htmlFor="copy-name">Draft name</label>
          <Input
            id="copy-name"
            maxLength={120}
            value={file?.draft.name}
            onChange={(e) =>
              file &&
              set({ ...file, draft: { ...file.draft, name: e.target.value } })
            }
          />
          {file?.draft.nodes
            .filter((n) => n.kind === "manual")
            .map((n) => (
              <label key={n.id}>
                Sample input JSON
                <textarea
                  className="block w-full rounded border bg-background p-2 font-mono text-xs"
                  rows={5}
                  value={n.config.json}
                  onChange={(e) =>
                    set({
                      ...file,
                      draft: {
                        ...file.draft,
                        nodes: file.draft.nodes.map((node) =>
                          node.id === n.id
                            ? {
                                ...node,
                                config: {
                                  ...node.config,
                                  json: e.target.value,
                                },
                              }
                            : node,
                        ),
                      },
                    })
                  }
                />
              </label>
            ))}
        </>
      ) : (
        <Input
          aria-label="Workflow file"
          type="file"
          accept=".json"
          disabled={reading || save.isPending}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            set(undefined);
            pick(new Map());
            save.reset();
            if (!f) return;
            if (f.size > 900000)
              return void toast.error("Choose a file under 900 KB.");
            read(true);
            try {
              set(parseTransfer(await f.text()));
            } catch {
              toast.error(
                "Invalid workflow. Choose a workflow/v1 JSON export.",
              );
            } finally {
              read(false);
            }
          }}
        />
      )}
      {file && (
        <>
          <p>
            {file.draft.name} · {file.draft.nodes.length} nodes ·{" "}
            {file.draft.edges.length} connections
          </p>
          {slots.map(({ n, options }) => (
            <label
              htmlFor={`map-${n.id}`}
              key={n.id}
              className="grid gap-1 break-all"
            >
              {n.label} · {n.config.method} {n.config.url}
              <NativeSelect
                id={`map-${n.id}`}
                value={choices.get(n.id) ?? ""}
                onChange={(e) =>
                  pick(new Map(choices).set(n.id, e.target.value))
                }
              >
                <NativeSelectOption value="">
                  {options.length
                    ? "Choose credential"
                    : "No matching credentials"}
                </NativeSelectOption>
                {options.map((c) => (
                  <NativeSelectOption key={c.id} value={c.id}>
                    {c.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
          ))}
          {save.error && (
            <p role="alert">
              {apiMessage(save.error, "Could not import this draft.")}
            </p>
          )}
          <Button
            disabled={
              save.isPending ||
              slots.some(
                ({ n, options }) =>
                  !options.some((c) => c.id === choices.get(n.id)),
              )
            }
            onClick={() =>
              save.mutate([remap(file, choices)], {
                onSuccess: (w) => router.push(`/builder?workflow=${w.id}`),
              })
            }
          >
            Create draft
          </Button>
        </>
      )}
    </>
  );
}
