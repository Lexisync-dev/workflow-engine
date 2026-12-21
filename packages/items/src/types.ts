import type { Json } from "@workflow/types";

export type WorkflowItem = { index: number; json: Json };
export type ItemCollection = { count: number; items: WorkflowItem[] };
