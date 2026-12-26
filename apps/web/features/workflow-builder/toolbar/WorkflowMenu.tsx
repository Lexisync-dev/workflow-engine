import {
  Button,
  DropdownMenu,
  DropdownMenuCheckboxItem,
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
import { listWorkflows } from "../../../lib/api/actions";
import { apiMessage } from "../../../lib/query/client";
import { workflowKeys } from "../../../lib/query/keys";
import { useApiQuery } from "../../../lib/query/useApi";
import { usePreferences } from "../../../lib/stores/preferences";
import { orderStarterName } from "../model/order-starter";

export function WorkflowMenu({
  disabled,
  localSave,
  recovery,
  debug,
  commands,
  autosave,
  open,
}: {
  disabled: boolean;
  autosave?: {
    enabled: boolean;
    toggle: (on: boolean) => void;
    copy: () => void;
    canCopy: boolean;
  };
  debug?: () => void;
  commands?: () => void;
  recovery: { enabled: boolean; toggle: (active: boolean) => void };
  localSave: () => void;
  open: (id?: string) => void;
}) {
  const shortcut = usePreferences((s) => s.shortcut);
  const [visible, setVisible] = useState(false);
  const { data, error } = useApiQuery(
    workflowKeys.list,
    () => listWorkflows(),
    { enabled: visible },
  );
  const items = error ? undefined : data;
  return (
    <DropdownMenu onOpenChange={setVisible}>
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
        {commands && (
          <DropdownMenuItem onSelect={commands}>
            Command palette{" "}
            <kbd className="ml-auto text-xs">
              Ctrl / ⌘ {shortcut.toUpperCase()}
            </kbd>
          </DropdownMenuItem>
        )}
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
        <DropdownMenuCheckboxItem
          checked={recovery.enabled}
          onCheckedChange={recovery.toggle}
        >
          Autosave recovery copies in this tab
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          disabled={!autosave}
          checked={autosave?.enabled ?? false}
          onCheckedChange={autosave?.toggle}
        >
          Autosave edits to server
        </DropdownMenuCheckboxItem>
        {autosave && (
          <DropdownMenuItem
            disabled={!autosave.canCopy}
            onSelect={autosave.copy}
          >
            Save as new draft
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={!debug} onSelect={debug}>
          Run with breakpoints
        </DropdownMenuItem>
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
            {error
              ? apiMessage(
                  error,
                  "Could not load workflows. Reopen this menu to retry.",
                )
              : items
                ? "No saved workflows"
                : "Loading…"}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
