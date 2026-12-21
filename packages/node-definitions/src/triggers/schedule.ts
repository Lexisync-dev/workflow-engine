import { Cron } from "croner";
import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";

export function scheduleTimes(
  config: Record<string, unknown>,
  after = new Date(),
  count = 5,
) {
  const { cron, timezone } = config;
  if (
    typeof cron !== "string" ||
    cron.length > 100 ||
    !/^[0-9*/,-]+( [0-9*/,-]+){4}$/.test(cron) ||
    cron.includes("/0") ||
    /[0-9]{3}/.test(cron)
  )
    invalid("Use five numeric cron fields, starting with minutes.");
  if (typeof timezone !== "string" || !timezone || timezone.length > 80)
    invalid("Choose a time zone.");
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    invalid("Choose a valid IANA time zone.");
  }
  const times: Date[] = [];
  try {
    const rule = new Cron(cron, { timezone, paused: true });
    let cursor = after;
    // During a fall-back overlap a wall time can resolve to an earlier instant.
    for (let i = 0; i < count + 180 && times.length < count; i++) {
      const next = rule.nextRun(cursor);
      if (!next) break;
      if (next <= cursor) {
        cursor = new Date(cursor.getTime() + 60000);
        continue;
      }
      times.push(next);
      cursor = next;
    }
  } catch {
    invalid("Check the cron ranges and steps.");
  }
  if (!times.length)
    invalid("No upcoming occurrence. Check the date and time.");
  return times;
}

export function scheduleInput(
  config: Record<string, unknown>,
  at: Date,
  mode: "scheduled" | "manual" | "preview",
) {
  return {
    scheduledAt: at.toISOString(),
    timezone: String(config.timezone),
    cron: String(config.cron),
    mode,
  };
}

export const scheduleDefinition = {
  type: "schedule",
  category: "triggers",
  name: "Schedule Trigger",
  version: 1,
  color: "#bd6323",
  ports: ["out"],
  properties: [
    { key: "cron", label: "Cron expression" },
    { key: "timezone", label: "Time zone" },
  ],
  defaults: { cron: "0 9 * * *", timezone: "UTC" },
  hint: "Publish and activate to start scheduling. Use Run for a one-off execution. Read $json.scheduledAt downstream.",
  validate(config) {
    scheduleTimes(config, new Date(), 1);
  },
} satisfies NodeDefinition;
