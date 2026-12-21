import { flattenItems, groupItems, readCollection } from "@workflow/items";
import type { Json, PlaygroundKind } from "@workflow/types";
import { checkJson } from "../core/validation";
import { dateTimeTransform } from "./date-time";
import { flattenOptions } from "./flatten";
import { groupOptions } from "./group-by";
import { textTransform } from "./text";

export type TransformKind = "groupBy" | "flatten" | "dateTime" | "text";
export function isTransform(kind: PlaygroundKind): kind is TransformKind {
  return (
    kind === "groupBy" ||
    kind === "flatten" ||
    kind === "dateTime" ||
    kind === "text"
  );
}
export function transform(
  kind: TransformKind,
  config: Record<string, unknown>,
  input: Json,
) {
  switch (kind) {
    case "dateTime":
      return dateTimeTransform(config)(input);
    case "text":
      return textTransform(config)(input);
    default: {
      const rows = readCollection(input);
      const result =
        kind === "groupBy"
          ? groupItems(rows, groupOptions(config))
          : flattenItems(rows, flattenOptions(config));
      checkJson(result);
      return result;
    }
  }
}
