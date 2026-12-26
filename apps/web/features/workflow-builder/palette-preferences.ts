import type { PlaygroundKind } from "@workflow/contracts";
import { definitions } from "@workflow/node-definitions";
import { create } from "zustand";

const key = "workflow:palette:v1";
const recentLimit = 3;
type Preferences = { favorites: PlaygroundKind[]; recent: PlaygroundKind[] };

function kinds(value: unknown) {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value.filter(
        (kind): kind is PlaygroundKind =>
          typeof kind === "string" && Object.hasOwn(definitions, kind),
      ),
    ),
  ];
}

export function createPalettePreferences(
  storage: () => Pick<Storage, "getItem" | "setItem">,
) {
  let loaded = false;
  return create<
    Preferences & {
      load: () => void;
      toggle: (kind: PlaygroundKind) => void;
      record: (kind: PlaygroundKind) => void;
    }
  >((set, get) => {
    function load() {
      if (loaded) return;
      loaded = true;
      try {
        const data = JSON.parse(storage().getItem(key) ?? "{}");
        set({
          favorites: kinds(data.favorites),
          recent: kinds(data.recent).slice(0, recentLimit),
        });
      } catch {
        // Storage may be disabled or contain an unreadable older preference.
      }
    }
    function save(change: Partial<Preferences>) {
      set(change);
      const { favorites, recent } = get();
      try {
        storage().setItem(key, JSON.stringify({ favorites, recent }));
      } catch {
        // Keep the in-memory preferences available for this session.
      }
    }
    return {
      favorites: [],
      recent: [],
      load,
      toggle(kind) {
        load();
        const { favorites } = get();
        save({
          favorites: favorites.includes(kind)
            ? favorites.filter((k) => k !== kind)
            : [...favorites, kind],
        });
      },
      record(kind) {
        load();
        save({
          recent: [kind, ...get().recent.filter((k) => k !== kind)].slice(
            0,
            recentLimit,
          ),
        });
      },
    };
  });
}

export const usePalettePreferences = createPalettePreferences(
  () => window.localStorage,
);
