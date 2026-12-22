import type { PlaygroundEntry } from "@workflow/contracts";

export function libraryRows(
  entries: PlaygroundEntry[],
  search: string,
  status: string,
  sort: string,
) {
  const term = search.trim().toLowerCase();
  const rows = entries.filter(
    (w) =>
      w.name.toLowerCase().includes(term) &&
      (status === "all" ||
        (status === "active"
          ? w.activeVersionNo != null
          : w.published === (status === "published"))),
  );
  if (sort === "name") rows.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "oldest") rows.reverse();
  return rows;
}
