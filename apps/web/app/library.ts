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

export type Organization = {
  folder?: string;
  tags?: string[];
  favorite?: boolean;
  opened?: number;
};
export function tags(text: string) {
  return [
    ...new Set(
      text
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ].slice(0, 12);
}
export function personalRows(
  entries: PlaygroundEntry[],
  prefs: Record<string, Organization>,
  group: string,
) {
  const result = entries.filter(({ id }) => {
    const item = prefs[id];
    if (group === "all") return true;
    if (group === "favorites") return item?.favorite;
    if (group === "recent") return item?.opened;
    if (group.startsWith("folder:")) return item?.folder === group.slice(7);
    return item?.tags?.includes(group.slice(4));
  });
  return group === "recent"
    ? result
        .sort((a, b) => (prefs[b.id]?.opened ?? 0) - (prefs[a.id]?.opened ?? 0))
        .slice(0, 12)
    : result;
}
