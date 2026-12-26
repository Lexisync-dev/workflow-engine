import type { PlaygroundVersion, ScheduleAction } from "@workflow/contracts";
import { scheduleTimes } from "@workflow/node-definitions";
import {
  Button,
  Input,
  Label,
  NativeSelect,
  NativeSelectOption,
} from "@workflow/ui";
import { Clock3 } from "lucide-react";
import { useEffect, useState } from "react";
import { changeSchedule, scheduleStatus } from "../../../lib/api/actions";
import { useApiMutation, useApiQuery } from "../../../lib/query/useApi";
import s from "../builder.module.css";

const presets = [
  ["* * * * *", "Every minute"],
  ["*/5 * * * *", "Every 5 minutes"],
  ["*/15 * * * *", "Every 15 minutes"],
  ["*/30 * * * *", "Every 30 minutes"],
  ["0 * * * *", "Every hour"],
  ["0 */2 * * *", "Every 2 hours"],
  ["0 9 * * *", "Daily at 09:00"],
  ["0 9 * * 1-5", "Weekdays at 09:00"],
  ["0 9 * * 1", "Mondays at 09:00"],
  ["0 9 1 * *", "First of each month at 09:00"],
];
const zones = ["UTC", ...Intl.supportedValuesOf("timeZone")];

export function Upcoming({ config }: { config: Record<string, string> }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);
  let dates: Date[];
  try {
    dates = scheduleTimes(config, now);
  } catch (error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error instanceof Error ? error.message : "Invalid schedule"}
      </p>
    );
  }
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: config.timezone,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "shortOffset",
  });
  return (
    <div className="rounded-xl border bg-muted/30 p-3 text-xs">
      <div className="mb-2 flex items-center gap-2 font-medium">
        <Clock3 size={15} /> Next five times · Preview
      </div>
      <ol className="divide-y tabular-nums">
        {dates.map((at) => (
          <li className="py-1.5" key={at.toISOString()}>
            <time dateTime={at.toISOString()}>{fmt.format(at)}</time>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ScheduleSettings({
  config,
  change,
}: {
  config: Record<string, string>;
  change: (config: Record<string, string>) => void;
}) {
  const [custom, setCustom] = useState(false);
  const showCron = custom || !presets.some(([cron]) => config.cron === cron);
  return (
    <>
      <div className={s.field}>
        <Label htmlFor="frequency">Repeat</Label>
        <NativeSelect
          id="frequency"
          value={showCron ? "custom" : config.cron}
          onChange={(e) => {
            const cron = e.target.value;
            setCustom(cron === "custom");
            if (cron !== "custom") change({ ...config, cron });
          }}
        >
          {presets.map(([cron, label]) => (
            <NativeSelectOption key={cron} value={cron}>
              {label}
            </NativeSelectOption>
          ))}
          <NativeSelectOption value="custom">Custom cron</NativeSelectOption>
        </NativeSelect>
      </div>
      {showCron && (
        <div className={s.field}>
          <Label htmlFor="cron">Cron expression</Label>
          <Input
            id="cron"
            className="font-mono"
            value={config.cron}
            maxLength={100}
            onChange={(e) => change({ ...config, cron: e.target.value })}
          />
          <small>Minute · Hour · Day · Month · Weekday</small>
        </div>
      )}
      <div className={s.field}>
        <Label htmlFor="timezone">Time zone</Label>
        <NativeSelect
          id="timezone"
          value={config.timezone}
          onChange={(e) => change({ ...config, timezone: e.target.value })}
        >
          {Array.from(new Set([...zones, config.timezone])).map((zone) => (
            <NativeSelectOption key={zone} value={zone}>
              {zone}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <Upcoming config={config} />
    </>
  );
}

export function SchedulePanel({
  version,
  saved,
  schedule,
}: {
  version: PlaygroundVersion;
  saved: boolean;
  schedule: boolean;
}) {
  const key = ["schedule", version.id, version.revision];
  const query = useApiQuery(key, () => scheduleStatus(version.id), {
    gcTime: 0,
    refetchInterval: schedule ? 15000 : false,
  });
  const mutation = useApiMutation(changeSchedule, [key]);
  const state = query.data;
  if (!schedule && !state?.activeVersionId) return null;
  const error = query.error ?? mutation.error;
  function change(action: ScheduleAction["action"]) {
    if (state)
      mutation.mutate(
        [
          version.id,
          {
            action,
            revision: version.revision,
            activeVersionId: state.activeVersionId,
          },
        ],
        { onError: () => void query.refetch() },
      );
  }
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
      {state && (
        <>
          <strong className="text-sm">
            {state.activeVersionNo
              ? `Schedule active · v${state.activeVersionNo}`
              : "Schedule inactive"}
          </strong>
          <div className="space-y-1 text-xs text-muted-foreground">
            {state.lastScheduledAt && (
              <p>
                Last scheduled · {new Date(state.lastScheduledAt).toUTCString()}
              </p>
            )}
            {state.lastStartedAt && (
              <p>
                Last started · {new Date(state.lastStartedAt).toUTCString()}
              </p>
            )}
            {state.nextAt && (
              <p>Next due · {new Date(state.nextAt).toUTCString()}</p>
            )}
          </div>
          {state.activeVersionId && (
            <Button
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => change("deactivate")}
            >
              Deactivate schedule v{state.activeVersionNo}
            </Button>
          )}
          {schedule && state.activeVersionId !== version.versionId && (
            <Button
              disabled={!saved || !version.published || mutation.isPending}
              onClick={() => change("activate")}
            >
              Activate schedule v{version.versionNo}
            </Button>
          )}
        </>
      )}
    </>
  );
}
