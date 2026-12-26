import {
  ExpressionError,
  editingReference,
  expressionFields,
  validateExpression,
} from "@workflow/expressions";
import { type PreviewSnapshot, previewContext } from "./expression-preview";

const mappingMime = "application/x-workflow-field";
export const pageSize = 30;
export type Upstream = { id: string; label: string };

// Native drag data crosses browser boundaries. Keep the path in this editor
// and put only a marker on the transferable.
export function createFieldDrag() {
  let active: { path: string; snapshot: PreviewSnapshot } | undefined;
  return {
    start(path: string, snapshot: PreviewSnapshot, transfer: DataTransfer) {
      transfer.effectAllowed = "copy";
      transfer.setData(mappingMime, "field");
      active = { path, snapshot };
    },
    accepts(transfer: DataTransfer) {
      return !!active && transfer.types.includes(mappingMime);
    },
    drop(transfer: DataTransfer, snapshot?: PreviewSnapshot) {
      const item = active;
      active = undefined;
      if (
        item &&
        item.snapshot === snapshot &&
        transfer.types.includes(mappingMime)
      )
        return item.path;
    },
    cancel() {
      active = undefined;
    },
  };
}

export function mappingSources(
  upstream: Upstream[],
  snapshot: PreviewSnapshot,
) {
  return upstream.filter(({ id }) => snapshot.outputs.has(id));
}

export function outputFields(
  snapshot: PreviewSnapshot,
  upstream: Upstream[],
  parent: string,
  search: string,
  page: number,
) {
  const context = previewContext("", snapshot);
  const fields = [];
  const query = search.trim().toLowerCase();
  let skip = page * pageSize;
  for (const field of expressionFields(
    parent,
    context,
    upstream.map((n) => n.id),
  )) {
    if (!field.key.toLowerCase().includes(query)) continue;
    if (skip > 0) {
      skip--;
      continue;
    }
    if (fields.length === pageSize) return { fields, more: true };
    fields.push({ ...field, path: parent + field.insert });
  }
  return { fields, more: false };
}

// A drop targets the editor's selection or caret. A caret inside a reference
// replaces that reference so braces cannot become nested.
export function mapField(
  value: string,
  path: string,
  ancestors: string[],
  selection?: { start: number; end: number },
) {
  const reference = `{{ ${path} }}`;
  const first = editingReference(value, 2);
  const replaceAll = first?.end === value.length;
  let { start, end } = selection ?? {
    start: replaceAll ? 0 : value.length,
    end: value.length,
  };
  const active = editingReference(value, start);
  if (active && end <= active.end && (active.closed || end === value.length)) {
    start = active.start;
    end = active.end;
  }
  const text = value.slice(0, start) + reference + value.slice(end);
  try {
    validateExpression(text, ancestors);
  } catch (error) {
    if (error instanceof ExpressionError) return { error: error.message };
    throw error;
  }
  return { text, caret: start + reference.length };
}

// A transient mapping context. The empty key is reserved for the focused input.
export function mappingSnapshot(
  nodeId: string,
  source: string | PreviewSnapshot,
  override?: string,
): PreviewSnapshot | undefined {
  const snapshot = typeof source === "string" ? undefined : source;
  try {
    const input = previewContext(nodeId, source, override).json;
    return {
      label: snapshot?.label ?? "Sample",
      outputs: snapshot?.outputs ?? new Map(),
      inputs: new Map([["", input]]),
      executionId: snapshot?.executionId,
    };
  } catch {
    return snapshot ? { ...snapshot, inputs: new Map() } : undefined;
  }
}
