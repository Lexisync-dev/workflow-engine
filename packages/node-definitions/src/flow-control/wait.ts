import { instant } from "@workflow/conditions";
import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";

const units = { seconds: 1000, minutes: 60000, hours: 3600000, days: 86400000 };
export function waitUntil(
  { mode, amount, unit, until }: Record<string, unknown>,
  now: Date,
) {
  if (mode === "until") {
    const time = instant(until);
    if (
      typeof until !== "string" ||
      !until.includes("T") ||
      !Number.isFinite(time)
    )
      invalid(
        "Enter an ISO timestamp with a time zone, such as 2030-01-01T12:00:00Z.",
      );
    return new Date(time);
  }
  if (
    mode !== "duration" ||
    typeof amount !== "string" ||
    !/^\d+$/.test(amount) ||
    typeof unit !== "string" ||
    !Object.hasOwn(units, unit)
  )
    invalid("Choose a duration in whole units.");
  const ms = Number(amount) * units[unit as keyof typeof units];
  if (ms < 1000 || ms > 30 * units.days)
    invalid("Choose a duration from 1 second to 30 days.");
  return new Date(now.getTime() + ms);
}

export const waitDefinition: NodeDefinition = {
  type: "wait",
  category: "flow-control",
  version: 1,
  ports: ["out"],
  name: "Wait",
  color: "#B57323",
  properties: [
    {
      key: "mode",
      label: "Wait",
      options: { duration: "For a duration", until: "Until a date and time" },
    },
    {
      key: "amount",
      when: { key: "mode", values: ["duration"] },
      control: "integer",
      label: "Duration",
    },
    {
      key: "unit",
      when: { key: "mode", values: ["duration"] },
      label: "Unit",
      options: {
        seconds: "Seconds",
        minutes: "Minutes",
        hours: "Hours",
        days: "Days",
      },
    },
    {
      key: "until",
      when: { key: "mode", values: ["until"] },
      label: "Date and time (ISO 8601 with zone)",
    },
  ],
  defaults: { mode: "duration", amount: "30", unit: "seconds", until: "" },
  hint: "Pause the whole run for up to 30 days or until a timestamp such as 2030-01-01T12:00:00Z. Test skips the delay.",
  validate(config) {
    waitUntil(config, new Date(0));
  },
};
