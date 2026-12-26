import type { PlaygroundEntry } from "@workflow/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Input,
  toast,
} from "@workflow/ui";
import { Copy, Ellipsis, Pencil } from "lucide-react";
import { useState } from "react";
import { apiMessage } from "../../lib/api/query";
import { useApiMutation } from "../../lib/api/useApi";
import {
  createTemplate,
  loadWorkflow,
  manageWorkflow,
} from "../workflow-builder/actions";
import { workflowKeys } from "../workflow-builder/query-keys";
import { portable } from "./transfer";

export function WorkflowActions({ entry }: { entry: PlaygroundEntry }) {
  const [edit, setEdit] = useState<{
    action: "Rename" | "Duplicate";
    revision: number;
    name: string;
  }>();
  const [template, show] = useState(false);
  const create = useApiMutation(createTemplate, [["templates"]]);
  const download = useApiMutation(loadWorkflow);
  const mutation = useApiMutation(manageWorkflow, [
    workflowKeys.list,
    ["versions", entry.id],
  ]);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={`Manage ${entry.name}`}
          >
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => show(true)}>
            Save as template
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={download.isPending}
            onSelect={() => {
              if (
                !window.confirm(
                  "Export configuration, sample data and notes? Review any sensitive literals before sharing. Credential references are removed.",
                )
              )
                return;
              download.mutate([entry.id], {
                onSuccess: (w) => {
                  const link = document.createElement("a");
                  link.href = URL.createObjectURL(
                    new Blob([JSON.stringify(portable(w), null, 2)], {
                      type: "application/json",
                    }),
                  );
                  link.download = `${w.name}.json`;
                  link.click();
                  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
                },
                onError: () => toast.error("Export failed. Try again."),
              });
            }}
          >
            Export JSON
          </DropdownMenuItem>
          {(["Rename", "Duplicate"] as const).map((action) => (
            <DropdownMenuItem
              key={action}
              onSelect={() => {
                mutation.reset();
                setEdit({
                  action,
                  revision: entry.revision,
                  name:
                    action === "Rename"
                      ? entry.name
                      : `${entry.name.slice(0, 113)} (copy)`,
                });
              }}
            >
              {action === "Rename" ? <Pencil /> : <Copy />}
              {action}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={template} onOpenChange={show}>
        <DialogContent>
          <DialogTitle>Save as template</DialogTitle>
          <DialogDescription>
            Share the saved graph, notes and sample data with the workspace.
            Check for sensitive literals first. Credential bindings and error
            workflow links are removed.
          </DialogDescription>
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              create.mutate(
                [
                  entry.id,
                  entry.revision,
                  String(data.get("name")),
                  String(data.get("category")),
                ],
                {
                  onSuccess: () => {
                    show(false);
                    toast.success("Template saved");
                  },
                  onError: (e) =>
                    toast.error(apiMessage(e, "Could not save template.")),
                },
              );
            }}
          >
            <Input
              aria-label="Template name"
              name="name"
              defaultValue={entry.name}
              maxLength={120}
              required
            />
            <Input
              name="category"
              aria-label="Category"
              placeholder="Category"
              maxLength={60}
              required
            />
            <Button disabled={create.isPending}>Save template</Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!edit}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) setEdit(undefined);
        }}
      >
        {edit && (
          <DialogContent showCloseButton={false}>
            <DialogTitle>{edit.action} workflow</DialogTitle>
            <DialogDescription>
              {edit.action === "Duplicate"
                ? "The copy starts as a draft without runs or active triggers."
                : "The workflow keeps its versions and execution history."}
            </DialogDescription>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!edit.name.trim() || mutation.isPending) return;
                mutation.mutate(
                  [entry.id, edit.revision, edit.name.trim(), edit.action],
                  {
                    onSuccess: () => {
                      toast.success(
                        edit.action === "Rename"
                          ? "Workflow renamed"
                          : "Draft created",
                      );
                      setEdit(undefined);
                    },
                  },
                );
              }}
            >
              <Input
                aria-label="Workflow name"
                required
                maxLength={120}
                value={edit.name}
                disabled={mutation.isPending}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
              {mutation.error && (
                <p role="alert">
                  {apiMessage(
                    mutation.error,
                    "Refresh to check the workflow before trying again.",
                  )}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={mutation.isPending}
                  onClick={() => setEdit(undefined)}
                >
                  Cancel
                </Button>
                <Button disabled={mutation.isPending || !edit.name.trim()}>
                  {edit.action}
                </Button>
              </div>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
