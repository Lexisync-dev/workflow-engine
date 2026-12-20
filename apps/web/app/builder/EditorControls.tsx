import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
  toast,
} from "@workflow/ui";
import {
  ClipboardPaste,
  Copy,
  CopyPlus,
  Keyboard,
  Redo2,
  Save,
  Scissors,
  Trash2,
  Undo2,
} from "lucide-react";
import { Fragment, useEffect, useEffectEvent } from "react";
import s from "./builder.module.css";
import { canInsert } from "./builder-store";
import { type EditorCommand, shortcut, shortcuts } from "./shortcuts";
import { useBuilderStore } from "./useBuilderStore";

const entries = [
  ["undo", "Undo", Undo2],
  ["redo", "Redo", Redo2],
  ["copy", "Copy node", Copy],
  ["cut", "Cut node", Scissors],
  ["paste", "Paste node", ClipboardPaste],
  ["duplicate", "Duplicate node", CopyPlus],
  ["delete", "Delete selection", Trash2],
  ["save", "Save workflow", Save],
] as const;

export function EditorControls({
  save,
  afterEdit,
  disabled,
  canSave,
}: {
  save: () => void;
  afterEdit: (fit: boolean) => void;
  disabled: boolean;
  canSave: boolean;
}) {
  const state = useBuilderStore((s) => s);
  const { nodes, edges, selected, clipboard, actions } = state;
  const node = nodes.find((n) => n.id === selected);
  const enabled: Record<EditorCommand, boolean> = {
    undo: state.canUndo,
    redo: state.canRedo,
    copy: !!node,
    cut: !!node,
    paste: canInsert(nodes, clipboard),
    duplicate: canInsert(nodes, node),
    delete: !!node || edges.some((e) => e.selected),
    save: canSave,
  };
  function execute(command: EditorCommand) {
    if (disabled || !enabled[command]) return;
    switch (command) {
      case "save":
        return save();
      case "copy":
        actions.copy();
        toast.success("Node copied");
        return;
      case "delete":
        actions.removeSelected();
        break;
      case "duplicate":
        actions.duplicate(selected);
        break;
      default:
        actions[command]();
    }
    afterEdit(command === "paste" || command === "duplicate");
  }
  const handle = useEffectEvent((event: KeyboardEvent) => {
    const command = shortcut(event);
    if (!command || disabled) return;
    const target = event.target;
    if (
      target instanceof Element &&
      (target.closest(
        'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="menu"],[role="dialog"],[role="alertdialog"]',
      ) ||
        target.closest("[data-action]"))
    )
      return;
    if (window.getSelection()?.isCollapsed === false) return;
    if (
      command === "delete" &&
      target instanceof Element &&
      target.closest('button,a,[role="tab"]')
    )
      return;
    if (
      !enabled[command] &&
      command !== "duplicate" &&
      command !== "save" &&
      command !== "undo" &&
      command !== "redo"
    )
      return;
    event.preventDefault();
    if (!event.repeat || command === "undo" || command === "redo")
      execute(command);
  });
  useEffect(() => {
    function listener(event: KeyboardEvent) {
      handle(event);
    }
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
  const modifier = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
  const hint = (id: EditorCommand) =>
    id === "delete" ? "Delete" : modifier + shortcuts[id];
  return (
    <div className={s.editTools}>
      {entries.slice(0, 2).map(([id, label, Icon]) => (
        <Button
          key={id}
          variant="ghost"
          size="icon-sm"
          disabled={disabled || !enabled[id]}
          title={`${label} (${hint(id)})`}
          aria-label={label}
          onClick={() => execute(id)}
        >
          <Icon />
        </Button>
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Editor shortcuts"
            title="Editor shortcuts"
            disabled={disabled}
          >
            <Keyboard />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {entries.map(([id, label, Icon]) => (
            <Fragment key={id}>
              {(id === "copy" || id === "save") && <DropdownMenuSeparator />}
              <DropdownMenuItem
                disabled={disabled || !enabled[id]}
                onSelect={() => execute(id)}
              >
                <Icon />
                {label}
                <DropdownMenuShortcut>{hint(id)}</DropdownMenuShortcut>
              </DropdownMenuItem>
            </Fragment>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
