import type { ItemCollection } from "@workflow/items";
export function CollectionSample({
  items,
  label,
}: {
  items: ItemCollection["items"];
  label: string;
}) {
  if (!items.length) return null;
  const text = JSON.stringify(items.slice(0, 3), null, 2);
  return (
    <details>
      <summary>{label} sample</summary>
      <pre>{text.length > 2048 ? `${text.slice(0, 2048)}…` : text}</pre>
      {items.length > 3 && <small>Showing the first 3 items.</small>}
    </details>
  );
}
