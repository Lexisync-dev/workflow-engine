"use server";

import type { PlaygroundDraft, TemplateEntry } from "@workflow/contracts";
import { request } from "./client";

import { id } from "./id";
export async function listTemplates() {
  return request<TemplateEntry[]>("templates");
}
export async function templateSnapshot(key: string) {
  return request<{ format: string; draft: PlaygroundDraft }>(
    `templates/${id(key)}`,
  );
}
export async function removeTemplate(key: string) {
  return request<{ id: string }>(`templates/${id(key)}/remove`, "POST");
}
export async function createTemplate(
  key: string,
  revision: number,
  name: string,
  category: string,
) {
  return request<{ id: string }>(`workflows/${id(key)}/templates`, "POST", {
    revision,
    name,
    category,
  });
}
