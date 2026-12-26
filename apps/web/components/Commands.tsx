"use client";
import {
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@workflow/ui";
import { ArrowUpRight, Search, Workflow } from "lucide-react";
import { useEffect, useState } from "react";
import { listWorkflows } from "../features/workflow-builder/actions";
import { workflowKeys } from "../features/workflow-builder/query-keys";
import { useApiQuery } from "../lib/api/useApi";
import { usePreferences } from "../lib/preferences";
import { opensCommands } from "./command-shortcut";

const destinations = [
  ["New workflow", "/builder?workflow=new"],
  ["Workflows", "/"],
  ["Executions", "/executions"],
  ["Analytics", "/analytics"],
  ["Credentials", "/credentials"],
  ["Dependencies", "/dependencies"],
  ["Notifications", "/notifications"],
  ["Settings", "/settings"],
  ["Templates", "/templates"],
  ["Design system", "/design-system"],
] as const;
export type Action = {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
};
export function Commands({
  builder,
  disabled = false,
  leave,
  groups = [],
}: {
  builder?: { open: boolean; toggle: (v: boolean) => void };
  disabled?: boolean;
  leave?: () => boolean;
  groups?: { title: string; items: Action[] }[];
}) {
  const shortcut = usePreferences((s) => s.shortcut);
  const [visible, set] = useState(false);
  const open = builder?.open ?? visible;
  const toggle = builder?.toggle ?? set;
  const entries = useApiQuery(workflowKeys.list, listWorkflows, {
    enabled: open,
  });
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (
        !opensCommands(e, shortcut) ||
        disabled ||
        (!open &&
          document.querySelector(
            '[role="dialog"][data-state="open"],[role="alertdialog"],[role="menu"]',
          ))
      )
        return;
      e.preventDefault();
      toggle(!open);
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [open, toggle, disabled, shortcut]);
  function go(href: string) {
    if (leave && !leave()) return;
    toggle(false);
    window.location.assign(href);
  }
  return (
    <>
      {!builder && (
        <Button
          variant="outline"
          size="sm"
          aria-label="Search commands and workflows"
          aria-keyshortcuts={`Control+${shortcut} Meta+${shortcut}`}
          onClick={() => toggle(true)}
        >
          <Search />
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden text-xs text-muted-foreground sm:inline">
            Ctrl / ⌘ {shortcut.toUpperCase()}
          </kbd>
        </Button>
      )}
      <Dialog open={open} onOpenChange={toggle}>
        <DialogContent
          showCloseButton={false}
          className="gap-0 overflow-hidden p-0"
        >
          <DialogTitle className="sr-only">Workspace commands</DialogTitle>
          <DialogDescription className="sr-only">
            Use arrow keys to select and Enter to open.
          </DialogDescription>
          <Command>
            <CommandInput
              placeholder={
                builder
                  ? "Find nodes, actions or workflows…"
                  : "Find actions or workflows…"
              }
            />
            <CommandList className="max-h-[60dvh]">
              <CommandEmpty>No matching commands</CommandEmpty>
              {groups.map((group) => (
                <CommandGroup key={group.title} heading={group.title}>
                  {group.items.map((item) => (
                    <CommandItem
                      key={item.id}
                      value={`${group.title} ${item.id} ${item.label}`}
                      onSelect={() => {
                        toggle(false);
                        item.run();
                      }}
                    >
                      {item.label}
                      <CommandShortcut>{item.hint}</CommandShortcut>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
              <CommandGroup heading="Navigate">
                {destinations.map(([label, url]) => (
                  <CommandItem
                    key={url}
                    value={`Navigate ${label}`}
                    onSelect={() => go(url)}
                  >
                    <ArrowUpRight />
                    {label}
                  </CommandItem>
                ))}
              </CommandGroup>
              <CommandGroup heading="Open workflow">
                {entries.data?.map((w) => (
                  <CommandItem
                    key={w.id}
                    value={`${w.id} ${w.name}`}
                    onSelect={() => go(`/builder?workflow=${w.id}`)}
                  >
                    <Workflow />
                    <span className="truncate">{w.name}</span>
                    <CommandShortcut>
                      v{w.versionNo} · {w.id.slice(0, 6)}
                    </CommandShortcut>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
          <div className="flex items-center gap-3 border-t px-4 py-2 text-xs text-muted-foreground">
            {entries.isPending
              ? "Loading workflows…"
              : entries.error
                ? "Workflow search unavailable"
                : "↑ ↓ Select · Enter Open · Esc Close"}
            {entries.error && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void entries.refetch()}
              >
                Retry
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
