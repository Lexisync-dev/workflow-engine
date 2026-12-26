import {
  policyDefaults,
  supportsPolicy,
  supportsRetry,
} from "@workflow/node-definitions";
import { Label, NativeSelect, NativeSelectOption } from "@workflow/ui";
import { ShieldAlert } from "lucide-react";
import s from "../builder.module.css";
import { InspectorSection } from "../inspector/InspectorSection";

export function ErrorSettings({
  kind,
  config,
  change,
}: {
  kind: string;
  config: Record<string, string>;
  change: (config: Record<string, string>) => void;
}) {
  if (!supportsPolicy(kind)) return null;
  const settings: Record<string, string> = { ...policyDefaults, ...config };
  function select(
    key: keyof typeof policyDefaults,
    label: string,
    options: Record<string, string>,
  ) {
    return (
      <div className={s.field}>
        <Label htmlFor={key}>{label}</Label>
        <NativeSelect
          id={key}
          className="w-full"
          value={settings[key]}
          onChange={(e) => change({ ...config, [key]: e.target.value })}
        >
          {Object.entries(options).map(([value, text]) => (
            <NativeSelectOption key={value} value={value}>
              {text}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
    );
  }
  const policies: Record<string, string> = {
    stop: "Stop workflow",
    continue: "Continue on normal output",
    route: "Use separate Error output",
  };
  const retries = supportsRetry(kind) ? Number(settings.retries) : 0;
  const summary = [
    policies[settings.onError] ?? "Check failure policy",
    retries > 0 && `${retries} ${retries === 1 ? "retry" : "retries"}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <InspectorSection
      icon={ShieldAlert}
      title="Error handling"
      summary={summary}
    >
      {select("onError", "On failure", policies)}
      {settings.onError !== "stop" && (
        <p className={s.hint}>
          Send a safe error object instead of the normal result.
        </p>
      )}
      {supportsRetry(kind) && (
        <>
          {select("retries", "Retries before handling", {
            0: "No retries",
            1: "1",
            2: "2",
            3: "3",
            4: "4",
            5: "5",
          })}
          {Number(settings.retries) > 0 && (
            <>
              {select("retryDelay", "Initial delay", {
                0: "Immediately",
                1: "1 second",
                5: "5 seconds",
                10: "10 seconds",
                30: "30 seconds",
                60: "1 minute",
                300: "5 minutes",
                3600: "1 hour",
                ...(config.retryDelay &&
                !["0", "1", "5", "10", "30", "60", "300", "3600"].includes(
                  config.retryDelay,
                )
                  ? { [config.retryDelay]: `${config.retryDelay} seconds` }
                  : {}),
              })}
              {settings.retryDelay !== "0" &&
                select("backoff", "Backoff", {
                  fixed: "Fixed",
                  exponential: "Double after each failure",
                })}
              <p className={s.hint}>
                Run pauses between retries. Test skips delays.
              </p>
            </>
          )}
        </>
      )}
    </InspectorSection>
  );
}
