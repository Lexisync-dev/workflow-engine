import type { PlaygroundDraft } from "@workflow/contracts";
export type Change = {
  kind: "Added" | "Removed" | "Changed";
  label: string;
  fields: string[];
};
export function changes(before: PlaygroundDraft, after: PlaygroundDraft) {
  const result: Change[] = [];
  const old = new Map(before.nodes.map((n) => [n.id, n]));
  const next = new Map(after.nodes.map((n) => [n.id, n]));
  for (const [id, n] of next) {
    const prev = old.get(id);
    const label = n.label || id;
    if (!prev) {
      result.push({ kind: "Added", label, fields: [] });
      continue;
    }
    const fields: string[] = [];
    if (prev.kind !== n.kind) fields.push("node type");
    if (prev.label !== n.label) fields.push("name");
    if (prev.x !== n.x || prev.y !== n.y) fields.push("position");
    for (const key of new Set([
      ...Object.keys(prev.config),
      ...Object.keys(n.config),
    ])) {
      if (prev.config[key] !== n.config[key]) fields.push(key);
    }
    if (fields.length) result.push({ kind: "Changed", label, fields });
  }
  for (const [id, n] of old)
    if (!next.has(id))
      result.push({ kind: "Removed", label: n.label || id, fields: [] });
  function links(draft: PlaygroundDraft) {
    const names = new Map(draft.nodes.map((n) => [n.id, n.label || n.id]));
    return new Map(
      draft.edges.map(({ source, target, sourcePort, targetPort = "in" }) => [
        JSON.stringify([source, sourcePort, target, targetPort]),
        `${names.get(source)} (${sourcePort}) → ${names.get(target)} (${targetPort})`,
      ]),
    );
  }
  const a = links(before),
    b = links(after);
  for (const [key, label] of a)
    if (!b.has(key)) result.push({ kind: "Removed", label, fields: [] });
  for (const [key, label] of b)
    if (!a.has(key)) result.push({ kind: "Added", label, fields: [] });
  if (
    JSON.stringify(before.annotations ?? []) !==
    JSON.stringify(after.annotations ?? [])
  )
    result.push({
      kind: "Changed",
      label: "Canvas notes or groups",
      fields: [],
    });
  return result;
}
