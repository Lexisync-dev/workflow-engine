import { definitions } from "@workflow/node-definitions";
import type { EditorSession } from "../store/editor.store";
import type { Draft } from "./graph";

export const storageKey = "workflow-playground-v1";
export const newPrefix = "workflow-new-v1:";
export type LocalDraft = Draft & Partial<Omit<EditorSession, "preview">>;
export const templates = {
  orders: "Route orders",
  totals: "Calculate totals",
  mapping: "Map fields",
};
export type Template = keyof typeof templates;
export type Creation = {
  key: string;
  template?: Template;
  restored?: LocalDraft;
};

export function isDraftId(id: string) {
  return /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);
}
export function readDraft(text: string | null): LocalDraft | null {
  if (!text) return null;
  try {
    const draft = JSON.parse(text) as LocalDraft;
    if (
      !Array.isArray(draft.nodes) ||
      !Array.isArray(draft.edges) ||
      (draft.name !== undefined && typeof draft.name !== "string") ||
      !draft.nodes.every(
        (node) =>
          typeof node.id === "string" &&
          Object.hasOwn(definitions, node.data.kind) &&
          node.data.config &&
          Number.isFinite(node.position.x) &&
          Number.isFinite(node.position.y),
      ) ||
      !draft.edges.every(
        (edge) =>
          typeof edge.source === "string" && typeof edge.target === "string",
      )
    )
      return null;
    return draft;
  } catch {
    return null;
  }
}

export function localEntries(storage: Storage) {
  const result: { id: string; name: string; href: string }[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key) continue;
    let href: string;
    if (key === storageKey) href = "/playground";
    else if (
      key.startsWith(newPrefix) &&
      isDraftId(key.slice(newPrefix.length))
    )
      href = `/workflows/new?draft=${key.slice(newPrefix.length)}`;
    else if (
      key.startsWith(`${storageKey}:`) &&
      isDraftId(key.slice(storageKey.length + 1))
    )
      href = `/workflows/${key.slice(storageKey.length + 1)}`;
    else continue;
    try {
      const draft = readDraft(storage.getItem(key));
      if (!draft || draft.dirty === false) continue;
      result.push({
        id: key,
        href,
        name:
          typeof draft.name === "string" && draft.name.trim()
            ? draft.name
            : "Untitled workflow",
      });
    } catch {
      /* Ignore individual unreadable drafts. */
    }
  }
  return result;
}
