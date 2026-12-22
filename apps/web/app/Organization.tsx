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

export function Organize({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const item = useOrganization((s) => s.items[id]);
  const patch = useOrganization((s) => s.patch);
  return (
    <>
      <Button
        aria-label={`Favorite ${name}`}
        aria-pressed={!!item?.favorite}
        variant="ghost"
        size="icon-sm"
        onClick={() => patch(id, { favorite: !item?.favorite })}
      >
        <Star fill={item?.favorite ? "currentColor" : "none"} />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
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
            Folders, tags, favorites and recently opened workflows are saved in
            this browser.
          </DialogDescription>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              patch(id, {
                folder: String(data.get("folder")).trim(),
                tags: tags(String(data.get("tags"))),
              });
              setOpen(false);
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
            <Button>Save</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
