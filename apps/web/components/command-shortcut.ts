export function opensCommands(e: KeyboardEvent, key = "k") {
  return (
    !e.defaultPrevented &&
    !e.isComposing &&
    !e.repeat &&
    !e.altKey &&
    !e.shiftKey &&
    !!(e.metaKey || e.ctrlKey) &&
    e.key.toLowerCase() === key
  );
}
