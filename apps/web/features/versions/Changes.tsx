import type { PlaygroundDraft } from "@workflow/contracts";
import { changes } from "./version-diff";
export function Changes({
  before,
  after,
}: {
  before: PlaygroundDraft;
  after: PlaygroundDraft;
}) {
  const rows = changes(before, after);
  if (!rows.length)
    return (
      <p className="my-3 text-sm text-muted-foreground">No graph changes.</p>
    );
  return (
    <ul className="my-3 max-h-64 divide-y overflow-auto text-sm">
      {rows.map(({ kind, label, fields }, index) => (
        <li
          className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2 py-2"
          // biome-ignore lint/suspicious/noArrayIndexKey: Read-only changes may have identical labels.
          key={index}
        >
          <span
            className={
              kind === "Removed"
                ? "text-destructive"
                : kind === "Added"
                  ? "text-emerald-700 dark:text-emerald-300"
                  : "text-muted-foreground"
            }
          >
            {kind}
          </span>
          <span className="break-words">
            {label}
            {fields.length > 0 && (
              <small className="block text-muted-foreground">
                {fields.join(", ")}
              </small>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
