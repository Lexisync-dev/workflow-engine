import type { CanvasAnnotation } from "@workflow/types";
import { z } from "zod";

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const color = z.enum(["amber", "mint", "sky", "rose", "violet"]);
const coordinate = z.number().min(-1e7).max(1e7);
const text = z
  .string()
  .refine(
    (value) => !value.includes("\0") && !/[\uD800-\uDFFF]/u.test(value),
    "Invalid annotation text.",
  );
export const CanvasAnnotationsSchema = z
  .array(
    z.discriminatedUnion("type", [
      z.strictObject({
        type: z.literal("note"),
        id,
        color,
        text: text.max(2000),
        x: coordinate,
        y: coordinate,
        width: z.number().min(200).max(900),
        height: z.number().min(120).max(800),
      }),
      z.strictObject({
        type: z.literal("group"),
        id,
        color,
        title: text.max(80),
        nodeIds: z.array(id).min(2).max(40),
      }),
    ]),
  )
  .max(40)
  .refine((items) => {
    const ids = items.map((item) => item.id);
    const members = items.flatMap((item) =>
      item.type === "group" ? item.nodeIds : [],
    );
    return (
      new Set(ids).size === ids.length &&
      new Set(members).size === members.length
    );
  }, "Use unique annotation IDs and only one group per node.");

export function pruneGroups(
  items: CanvasAnnotation[],
  nodes: { id: string }[],
): CanvasAnnotation[] {
  const ids = new Set(nodes.map((n) => n.id));
  return items
    .map((item) =>
      item.type === "group"
        ? { ...item, nodeIds: item.nodeIds.filter((id) => ids.has(id)) }
        : item,
    )
    .filter((item) => item.type === "note" || item.nodeIds.length >= 2);
}
