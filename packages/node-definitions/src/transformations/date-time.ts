import { instant } from "@workflow/conditions";
import { ItemError } from "@workflow/items";
import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";
import { fieldTransform, integer, scopeProperty } from "./transform-fields";

const operations = {
  iso: "ISO timestamp",
  date: "Calendar date",
  time: "Time of day",
  epoch: "Unix milliseconds",
  shift: "Add or subtract time",
  start: "Start of day",
};
const durations = {
  minutes: 60000,
  hours: 3600000,
  days: 86400000,
  weeks: 604800000,
};
export function dateTimeTransform(config: Record<string, unknown>) {
  const { operation, unit } = config;
  if (typeof operation !== "string" || !Object.hasOwn(operations, operation))
    invalid("Choose a date operation.");
  if (typeof unit !== "string" || !Object.hasOwn(durations, unit))
    invalid("Choose a time unit.");
  const delta =
    operation === "shift"
      ? integer(config.amount, -1000000, 1000000) *
        durations[unit as keyof typeof durations]
      : 0;
  return fieldTransform(config, (value, index) => {
    const ms =
      typeof value === "number" && Number.isSafeInteger(value)
        ? value
        : instant(value);
    const result = new Date(ms + delta);
    if (
      !Number.isFinite(result.getTime()) ||
      result.getUTCFullYear() < 0 ||
      result.getUTCFullYear() > 9999
    )
      throw new ItemError(`Invalid or out-of-range date at item ${index}.`);
    if (operation === "start") result.setUTCHours(0, 0, 0, 0);
    const iso = result.toISOString();
    switch (operation) {
      case "date":
        return iso.slice(0, 10);
      case "time":
        return iso.slice(11, 19);
      case "epoch":
        return result.getTime();
      default:
        return iso;
    }
  });
}
export const dateTimeDefinition = {
  type: "dateTime",
  name: "Date & Time",
  category: "transformations",
  version: 1,
  color: "#b3642c",
  ports: ["out"],
  defaults: {
    scope: "collection",
    operation: "iso",
    field: "date",
    output: "date",
    amount: "1",
    unit: "days",
  },
  properties: [
    scopeProperty,
    { key: "operation", label: "Operation", options: operations },
    { key: "field", label: "Date field" },
    { key: "amount", label: "Amount (negative to subtract)" },
    {
      key: "unit",
      label: "Unit",
      options: {
        minutes: "Minutes",
        hours: "Hours",
        days: "Days",
        weeks: "Weeks",
      },
    },
    { key: "output", label: "Output field" },
  ],
  hint: "Use YYYY-MM-DD, an ISO timestamp with a zone, or Unix milliseconds. Results use UTC. The output field is overwritten.",
  validate(config) {
    dateTimeTransform(config);
  },
} satisfies NodeDefinition;
