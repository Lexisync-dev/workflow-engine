export function opensCommands(e: KeyboardEvent) {
  return (
    !e.defaultPrevented &&
    !e.isComposing &&
    !e.repeat &&
    !e.altKey &&
    !e.shiftKey &&
    !!(e.metaKey || e.ctrlKey) &&
    e.key.toLowerCase() === "k"
  );
}
