import type { Json, JsonObject, JsonPrimitive } from "@workflow/types";
import {
  collection,
  ItemError,
  maxCollectionBytes,
  maxItems,
} from "./collection";
import type { ItemCollection, WorkflowItem } from "./types";

export const joinModes = {
  inner: "Inner",
  left: "Left",
  right: "Right",
  full: "Full outer",
  anti: "Left anti",
};
export const joinCollisions = {
  error: "Fail on conflict",
  left: "Prefer left",
  right: "Prefer right",
  nested: "Keep both sides nested",
};
type ReadKey = (json: Json, index: number) => Json | undefined;
export type JoinOptions = {
  mode: keyof typeof joinModes;
  collision: keyof typeof joinCollisions;
  leftKey: ReadKey;
  rightKey: ReadKey;
  limit: number;
};

function records(input: ItemCollection, read: ReadKey, side: string) {
  return input.items.map(({ json, index }) => {
    if (!json || typeof json !== "object" || Array.isArray(json))
      throw new ItemError(`Expected an object at ${side} item ${index}.`);
    const key = read(json, index);
    if (key != null && typeof key === "object")
      throw new ItemError(`Expected a scalar key at ${side} item ${index}.`);
    return { json, key, matched: false };
  });
}

// Group by typed keys once. Count pairs without materializing a Cartesian product.
export function planJoin(
  left: ItemCollection,
  right: ItemCollection,
  options: JoinOptions,
) {
  const { mode, collision, limit } = options;
  if (
    !Object.hasOwn(joinModes, mode) ||
    !Object.hasOwn(joinCollisions, collision) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > maxItems
  )
    throw new ItemError("Invalid Join options.");
  const a = records(left, options.leftKey, "left");
  const b = records(right, options.rightKey, "right");
  const groups = new Map<JsonPrimitive, typeof b>();
  for (const row of b) {
    if (row.key == null) continue;
    const group = groups.get(row.key);
    if (group) group.push(row);
    else groups.set(row.key, [row]);
  }
  let pairs = 0,
    unmatchedLeft = 0,
    unmatchedRight = b.length;
  const matches = a.map((row) => {
    const group = row.key == null ? undefined : groups.get(row.key);
    if (!group) {
      unmatchedLeft++;
      return undefined;
    }
    pairs += group.length;
    if (!group[0].matched) {
      for (const item of group) item.matched = true;
      unmatchedRight -= group.length;
    }
    return group;
  });
  const counts = { pairs, unmatchedLeft, unmatchedRight };
  const output = () => {
    const rows: WorkflowItem[] = [];
    const encoder = new TextEncoder();
    let bytes = 0;
    function emit(l?: JsonObject, r?: JsonObject) {
      if (rows.length >= limit)
        throw new ItemError(`Join exceeds the output limit of ${limit} items.`);
      if (
        collision === "error" &&
        l &&
        r &&
        Object.keys(l).some((k) => Object.hasOwn(r, k))
      )
        throw new ItemError(
          "Fields overlap. Choose a conflict policy or keep both sides nested.",
        );
      const json =
        collision === "nested"
          ? { left: l ?? null, right: r ?? null }
          : collision === "left"
            ? { ...r, ...l }
            : { ...l, ...r };
      const row = { index: rows.length, json };
      bytes += encoder.encode(JSON.stringify(row)).length;
      if (bytes > maxCollectionBytes)
        throw new ItemError("Collection exceeds 256 KiB.");
      rows.push(row);
    }
    a.forEach((row, i) => {
      const group = matches[i];
      if (group) {
        if (mode !== "anti")
          for (const other of group) emit(row.json, other.json);
      } else if (mode === "left" || mode === "full" || mode === "anti")
        emit(row.json);
    });
    if (mode === "right" || mode === "full")
      for (const row of b) if (!row.matched) emit(undefined, row.json);
    return collection(rows);
  };
  return { counts, output };
}
