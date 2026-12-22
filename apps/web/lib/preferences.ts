import { create } from "zustand";
export const defaults = {
  zone: "",
  shortcut: "k",
  delay: 1600,
  automatic: false,
  notices: "failures",
  days: 0,
};
export type Preferences = typeof defaults;
const key = "workflow:preferences:v1";
export function parsePreferences(text: string): Preferences {
  try {
    const p = JSON.parse(text);
    return {
      zone:
        p.zone === "UTC" || Intl.supportedValuesOf("timeZone").includes(p.zone)
          ? p.zone
          : "",
      shortcut: ["k", "j", "/"].includes(p.shortcut) ? p.shortcut : "k",
      delay: [1600, 3000, 5000].includes(p.delay) ? p.delay : 1600,
      automatic: p.automatic === true,
      notices: ["off", "failures", "all"].includes(p.notices)
        ? p.notices
        : defaults.notices,
      days: [7, 30, 90].includes(p.days) ? p.days : 0,
    };
  } catch {
    return { ...defaults };
  }
}
export const usePreferences = create<
  Preferences & {
    hydrate: () => void;
    update: (patch: Partial<Preferences>) => boolean;
  }
>((set, get) => ({
  ...defaults,
  hydrate() {
    try {
      set(parsePreferences(localStorage.getItem(key) ?? "{}"));
    } catch {
      set(defaults);
    }
  },
  update(patch) {
    const next = parsePreferences(JSON.stringify({ ...get(), ...patch }));
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  },
}));
export function displayTime(value: string, zone: string) {
  return new Date(value).toLocaleString(undefined, {
    timeZone: zone || undefined,
    timeZoneName: "short",
  });
}
