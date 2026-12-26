import type { PlaygroundEntry } from "@workflow/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  Input,
  toast,
} from "@workflow/ui";
import { FolderInput, Star } from "lucide-react";
import { useState } from "react";
import { create } from "zustand";
import { apiMessage } from "../../lib/api/query";
import { useApiMutation } from "../../lib/api/useApi";
import { organizeWorkflow } from "../workflow-builder/actions";
import { workflowKeys } from "../workflow-builder/query-keys";
import { type Organization, tags } from "./library";

const key = "workflow:library:v1";
export const useOrganization = create<{
  items: Record<string, Organization>;
  load: () => void;
  patch: (id: string, patch: Organization) => void;
}>((set, get) => ({
  items: {},
  load: () => {
    try {
      const raw = JSON.parse(localStorage.getItem(key) ?? "{}");
      const items: Record<string, Organization> = {};
      for (const [id, item] of Object.entries(
        raw as Record<string, Organization>,
      )) {
        if (!item || typeof item !== "object") continue;
        items[id] = {
          favorite: item.favorite === true,
          folder: typeof item.folder === "string" ? item.folder : "",
          tags: Array.isArray(item.tags)
            ? item.tags.filter((t) => typeof t === "string")
            : [],
          opened: typeof item.opened === "number" ? item.opened : 0,
        };
      }
      set({ items });
    } catch {
      /* Storage can be unavailable. */
    }
  },
  patch: (id, patch) => {
    const old = get().items;
    const items = { ...old, [id]: { ...old[id], ...patch } };
    set({ items });
    try {
      localStorage.setItem(key, JSON.stringify(items));
    } catch {
      toast.warning(
        "Browser storage unavailable. Changes only last for this session.",
      );
    }
  },
}));

export function Organize({ entry }: { entry: PlaygroundEntry }) {
  const { id, name } = entry;
  const local = useOrganization((s) => s.items[id]);
  const item = entry.organization ?? local;
  const [editing, edit] = useState<number>();
  const save = useApiMutation(organizeWorkflow, [workflowKeys.list]);
  function update(revision: number, changes: Organization) {
    save.mutate(
      [
        id,
        {
          revision,
          folder: item?.folder ?? "",
          tags: item?.tags ?? [],
          favorite: !!item?.favorite,
          ...changes,
        },
      ],
      {
        onSuccess: () => edit(undefined),
        onError: (e) =>
          toast.error(apiMessage(e, "Could not save organization.")),
      },
    );
  }
  return (
    <>
      <Button
        aria-label={`Favorite ${name}`}
        aria-pressed={!!item?.favorite}
        variant="ghost"
        size="icon-sm"
        disabled={save.isPending}
        onClick={() =>
          update(entry.organization?.revision ?? 0, {
            favorite: !item?.favorite,
          })
        }
      >
        <Star fill={item?.favorite ? "currentColor" : "none"} />
      </Button>
      <Dialog
        open={editing !== undefined}
        onOpenChange={(open) =>
          edit(open ? (entry.organization?.revision ?? 0) : undefined)
        }
      >
        <DialogTrigger asChild>
          <Button
            aria-label={`Organize ${name}`}
            title="Folder and tags"
            size="icon-sm"
            variant="ghost"
          >
            <FolderInput />
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogTitle>Organize {name}</DialogTitle>
          <DialogDescription>
            Folders, tags and favorites are shared across this workspace.
          </DialogDescription>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              if (editing === undefined) return;
              update(editing, {
                folder: String(data.get("folder")).trim(),
                tags: tags(String(data.get("tags"))),
              });
            }}
          >
            <label htmlFor="library-folder">
              Folder
              <Input
                maxLength={60}
                id="library-folder"
                name="folder"
                defaultValue={item?.folder}
              />
            </label>
            <label htmlFor="library-tags">
              Tags
              <Input
                id="library-tags"
                name="tags"
                maxLength={200}
                defaultValue={item?.tags?.join(", ")}
                placeholder="Up to 12, separated by commas"
              />
            </label>
            <Button disabled={save.isPending}>Save</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
