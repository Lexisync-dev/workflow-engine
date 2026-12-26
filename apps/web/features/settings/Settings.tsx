"use client";
import { Button, NativeSelect, NativeSelectOption, toast } from "@workflow/ui";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { WorkspaceShell } from "../../components/layout/WorkspaceShell";
import {
  defaults,
  type Preferences,
  usePreferences,
} from "../../lib/stores/preferences";

function Choice({
  title,
  hint,
  value,
  options,
  change,
}: {
  title: string;
  hint: string;
  value: string;
  options: string[][];
  change: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 py-5">
      <div className="max-w-md">
        <h2 className="font-medium">{title}</h2>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <NativeSelect
        aria-label={title}
        className="max-w-60"
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {options.map(([id, name]) => (
          <NativeSelectOption key={id} value={id}>
            {name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}
export default function Settings() {
  const prefs = usePreferences();
  const { theme, setTheme } = useTheme();
  const [mounted, ready] = useState(false);
  useEffect(() => ready(true), []);
  function change(patch: Partial<Preferences>) {
    if (!prefs.update(patch))
      toast.warning(
        "Browser storage unavailable. Preferences will reset on reload.",
      );
  }
  return (
    <WorkspaceShell page="Settings">
      <section className="max-w-4xl">
        <h1 className="text-3xl font-medium tracking-tight">
          Workspace settings
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Changes apply immediately in this browser.
        </p>
        <fieldset
          disabled={!mounted}
          aria-label="Workspace preferences"
          className="mt-6 min-w-0 divide-y border-y"
        >
          <Choice
            title="Appearance"
            hint="Use the device theme or choose a fixed palette."
            value={mounted ? (theme ?? "system") : "system"}
            options={[
              ["system", "System"],
              ["light", "Marble"],
              ["dark", "Charcoal"],
            ]}
            change={setTheme}
          />
          <Choice
            title="Execution time zone"
            hint="For execution timestamps. Calendar schedules use the trigger’s own time zone."
            value={prefs.zone}
            options={[
              ["", "Device"],
              ["UTC", "UTC"],
              ...Intl.supportedValuesOf("timeZone")
                .filter((z) => z !== "UTC")
                .map((z) => [z, z]),
            ]}
            change={(zone) => change({ zone })}
          />
          <Choice
            title="Server autosave"
            hint="Default for newly opened saved workflows. Published graphs stay immutable. Edits create drafts."
            value={String(prefs.automatic)}
            options={[
              ["false", "Manual save"],
              ["true", "Autosave"],
            ]}
            change={(v) => change({ automatic: v === "true" })}
          />
          <Choice
            title="Autosave delay"
            hint="Wait for a pause in editing before saving."
            value={String(prefs.delay)}
            options={[
              ["1600", "1.6 seconds"],
              ["3000", "3 seconds"],
              ["5000", "5 seconds"],
            ]}
            change={(v) => change({ delay: Number(v) })}
          />
          <Choice
            title="Command shortcut"
            hint="Open workflow search and builder actions."
            value={prefs.shortcut}
            options={["k", "j", "/"].map((k) => [
              k,
              `Ctrl / ⌘ ${k.toUpperCase()}`,
            ])}
            change={(shortcut) => change({ shortcut })}
          />
          <Choice
            title="Execution history window"
            hint="Default view in Executions. Older runs remain available. No stored runs are deleted."
            value={String(prefs.days)}
            options={[
              ["0", "All history"],
              ...["7", "30", "90"].map((d) => [d, `Last ${d} days`]),
            ]}
            change={(v) => change({ days: Number(v) })}
          />
          <Choice
            title="Run notifications"
            hint="In-app messages for worker runs tracked in this builder tab."
            value={prefs.notices}
            options={[
              ["off", "Off"],
              ["failures", "Failures only"],
              ["all", "All completions"],
            ]}
            change={(notices) => change({ notices })}
          />
        </fieldset>
        <Button
          disabled={!mounted}
          className="mt-5"
          variant="outline"
          onClick={() => {
            change(defaults);
            setTheme("system");
          }}
        >
          Reset preferences
        </Button>
      </section>
    </WorkspaceShell>
  );
}
