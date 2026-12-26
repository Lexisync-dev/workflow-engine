export const shortcuts = {
  undo: "Z",
  redo: "Shift+Z",
  autoLayout: "Shift+A",
  selectAll: "A",
  clearSelection: "Esc",
  copy: "C",
  cut: "X",
  paste: "V",
  duplicate: "D",
  delete: "Delete",
  save: "S",
};
export type EditorCommand = keyof typeof shortcuts;

export function shortcut(event: KeyboardEvent): EditorCommand | undefined {
  if (event.defaultPrevented || event.isComposing || event.altKey) return;
  const key = event.key.toLowerCase();
  if (!event.ctrlKey && !event.metaKey) {
    if (!event.shiftKey && key === "escape") return "clearSelection";
    if (event.shiftKey && key === "a") return "autoLayout";
    if (!event.shiftKey && (key === "delete" || key === "backspace"))
      return "delete";
    return;
  }
  if (event.shiftKey) return key === "z" ? "redo" : undefined;
  switch (key) {
    case "z":
      return "undo";
    case "y":
      return "redo";
    case "a":
      return "selectAll";
    case "c":
      return "copy";
    case "x":
      return "cut";
    case "v":
      return "paste";
    case "d":
      return "duplicate";
    case "s":
      return "save";
  }
}
