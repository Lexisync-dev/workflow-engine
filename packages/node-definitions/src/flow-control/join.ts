import {
  joinCollisions,
  joinModes,
  maxItems,
  planJoin,
  readCollection,
  splitOut,
} from "@workflow/items";
import type { Json } from "@workflow/types";
import { itemField } from "../core/item-field";
import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";

export function joinOptions({
  mode,
  collision,
  leftKey,
  rightKey,
  limit,
}: Record<string, unknown>) {
  if (typeof mode !== "string" || !Object.hasOwn(joinModes, mode))
    invalid("Choose a join mode.");
  if (
    typeof collision !== "string" ||
    !Object.hasOwn(joinCollisions, collision)
  )
    invalid("Choose a conflict policy.");
  if (
    typeof limit !== "string" ||
    !/^\d+$/.test(limit) ||
    Number(limit) < 1 ||
    Number(limit) > maxItems
  )
    invalid(`Choose an output limit from 1 to ${maxItems}.`);
  if (
    typeof leftKey !== "string" ||
    typeof rightKey !== "string" ||
    leftKey.length > 512 ||
    rightKey.length > 512
  )
    invalid("Enter two match fields up to 512 characters each.");
  return {
    mode: mode as keyof typeof joinModes,
    collision: collision as keyof typeof joinCollisions,
    leftKey: itemField(leftKey),
    rightKey: itemField(rightKey),
    limit: Number(limit),
  };
}

// A validated graph has both wires. A routed branch can be inactive at runtime.
export function joinPlan(
  config: Record<string, unknown>,
  inputs: readonly { port: string; value: Json }[],
) {
  const sides = new Map<string, Json>();
  for (const { port, value } of inputs) {
    if ((port !== "left" && port !== "right") || sides.has(port))
      invalid("Join expects unique Left and Right inputs.");
    sides.set(port, value);
  }
  const side = (name: string) => {
    const value = sides.get(name);
    return value === undefined ? splitOut([]) : readCollection(value);
  };
  return planJoin(side("left"), side("right"), joinOptions(config));
}

export const joinDefinition = {
  type: "join",
  name: "Join",
  category: "flow-control",
  version: 1,
  color: "#5962b6",
  inputs: [
    { id: "left", label: "Left" },
    { id: "right", label: "Right" },
  ],
  ports: ["out"],
  defaults: {
    mode: "inner",
    leftKey: "id",
    rightKey: "customerId",
    collision: "error",
    limit: "1000",
  },
  properties: [
    { key: "mode", label: "Join mode", options: joinModes },
    { key: "leftKey", label: "Left field" },
    { key: "rightKey", label: "Right field" },
    { key: "collision", label: "Field conflicts", options: joinCollisions },
    { key: "limit", label: "Maximum output items" },
  ],
  hint: "Match object rows by equal values of the same type. Missing and null keys never match. Duplicate keys produce every matching pair.",
  validate(config) {
    joinOptions(config);
  },
} satisfies NodeDefinition;
