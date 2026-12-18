import type { PlaygroundEntry } from "@workflow/contracts";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workflow/ui";
import {
  Cloud,
  FilePlus,
  FolderOpen,
  HardDrive,
  PackageOpen,
} from "lucide-react";
import { useState } from "react";
import { listWorkflows } from "./actions";
import { orderStarterName } from "./order-starter";

export function WorkflowMenu({
  disabled,
  localSave,
  open,
}: {
  disabled: boolean;
  localSave: () => void;
  open: (id?: string) => void;
}) {
  const [items, setItems] = useState<PlaygroundEntry[]>();
  const [error, setError] = useState("");
  async function refresh() {
    setItems(undefined);
    setError("");
    try {
      const entries = await listWorkflows();
      if ("error" in entries) setError(entries.error);
      else setItems(entries);
    } catch {
      setError("Could not load workflows. Reopen this menu to retry.");
    }
  }
  return (
    <DropdownMenu
      onOpenChange={(visible) => {
        if (visible) void refresh();
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          title="Open workflows"
          aria-label="Open workflows"
          disabled={disabled}
        >
          <FolderOpen />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuItem onSelect={() => open("new")}>
          <FilePlus />
          New workflow
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => open()}>
          <HardDrive />
          Open browser draft
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={localSave}>
          <HardDrive />
          Save a browser copy
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Starter templates</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => open("order-starter")}>
          <PackageOpen />
          {orderStarterName}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Saved workflows</DropdownMenuLabel>
        {items?.length ? (
          items.map(({ id, name }) => (
            <DropdownMenuItem key={id} onSelect={() => open(id)}>
              <Cloud />
              <span className="truncate">{name}</span>
              <span className="ml-auto text-xs text-muted-foreground">
                {id.slice(0, 6)}
              </span>
            </DropdownMenuItem>
          ))
        ) : (
          <DropdownMenuItem disabled>
            {error || (items ? "No saved workflows" : "Loading…")}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
