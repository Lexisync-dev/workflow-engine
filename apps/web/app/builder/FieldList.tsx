import { useVirtualizer } from "@tanstack/react-virtual";
import { toast } from "@workflow/ui";
import { useDeferredValue, useEffect, useMemo, useRef } from "react";
import { fieldExpression, inspectRows } from "./inspect-data";

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Copied");
  } catch {
    toast.error("Clipboard unavailable");
  }
}
export function FieldList({
  value,
  root,
  query,
  compare,
}: {
  value: unknown;
  root: string;
  query: string;
  compare?: unknown;
}) {
  const deferred = useDeferredValue(query.trim().toLowerCase());
  const fields = useMemo(
    () => inspectRows(value, root, "", compare),
    [value, root, compare],
  );
  const rows = useMemo(
    () =>
      deferred
        ? fields.filter((r) =>
            `${r.path} ${r.text}`.toLowerCase().includes(deferred),
          )
        : fields,
    [deferred, fields],
  );
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const region = ref.current;
    if (region && region.dataset.filter !== deferred) {
      region.scrollTop = 0;
      region.dataset.filter = deferred;
    }
  }, [deferred]);
  const list = useVirtualizer({
    count: rows.length,
    getScrollElement: () => ref.current,
    estimateSize: () => 80,
    overscan: 4,
  });
  return (
    <>
      <small role="status">
        {rows.length} {compare === undefined ? "fields" : "changes"}
      </small>
      <section
        ref={ref}
        aria-label="Matching fields"
        aria-busy={query.trim().toLowerCase() !== deferred}
        className="max-h-72 overflow-auto"
      >
        <div className="relative" style={{ height: list.getTotalSize() }}>
          {list.getVirtualItems().map(({ index, start }) => {
            const { path, text, raw } = rows[index],
              expr = fieldExpression(path);
            return (
              <div
                key={path}
                ref={list.measureElement}
                data-index={index}
                className="absolute inset-x-0 top-0 border-b py-2"
                style={{ transform: `translateY(${start}px)` }}
              >
                <code>{path}</code>
                <pre className="max-h-32 overflow-auto whitespace-pre-wrap text-muted-foreground">
                  {text}
                </pre>
                <div className="flex flex-wrap gap-3 text-xs [&_button]:underline-offset-4 [&_button:hover]:underline">
                  Copy
                  <button
                    type="button"
                    aria-label={`Copy path ${path}`}
                    onClick={() => copy(path)}
                  >
                    Path
                  </button>
                  {raw !== undefined && (
                    <button
                      type="button"
                      aria-label={`Copy value of ${path}`}
                      onClick={() => copy(raw)}
                    >
                      Value
                    </button>
                  )}
                  {expr && raw !== undefined && (
                    <button
                      type="button"
                      aria-label={`Copy expression for ${path}`}
                      title="Relative to this data as $json"
                      onClick={() => copy(expr)}
                    >
                      Expression
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
