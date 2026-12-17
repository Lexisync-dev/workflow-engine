"use server";

import type {
  PlaygroundDraft,
  PlaygroundEntry,
  PlaygroundVersion,
  SavedPlayground,
} from "@workflow/contracts";

import { key, request } from "../../lib/api/client";
export async function library() {
  return request<PlaygroundEntry[]>("workflows");
}
export async function openWorkflow(id: string) {
  return request<SavedPlayground>(`workflows/${key(id)}`);
}
export async function saveDraft(
  draft: PlaygroundDraft,
  current: PlaygroundVersion | null,
) {
  return current
    ? request<PlaygroundVersion>(`workflows/${key(current.id)}`, "PUT", {
        ...draft,
        revision: current.revision,
      })
    : request<PlaygroundVersion>("workflows", "POST", draft);
}
export async function publishDraft(current: PlaygroundVersion) {
  return request<PlaygroundVersion>(
    `workflows/${key(current.id)}/publish`,
    "POST",
    { revision: current.revision },
  );
}
