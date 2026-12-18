import type { PlaygroundEntry } from "@workflow/contracts";
export const sorts = {
  recent: "Recently updated",
  ascending: "Name A–Z",
  descending: "Name Z–A",
};
export type Sort = keyof typeof sorts;

export function filterEntries<T extends PlaygroundEntry>(
  entries: T[],
  query: string,
  sort: Sort,
) {
  const term = query.trim().toLowerCase();
  const matches = entries.filter((entry) =>
    entry.name.toLowerCase().includes(term),
  );
  if (sort !== "recent") {
    const collator = new Intl.Collator("en", {
      numeric: true,
      sensitivity: "base",
    });
    matches.sort(
      (a, b) =>
        collator.compare(a.name, b.name) * (sort === "ascending" ? 1 : -1),
    );
  }
  return matches;
}
