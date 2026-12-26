import type { StoreApi } from "zustand/vanilla";
import type { BuilderState } from "./builder-store";
export function previewActions(
  set: StoreApi<BuilderState>["setState"],
): Pick<BuilderState["actions"], "setPreview" | "clearPreview"> {
  return {
    setPreview: (patch) =>
      set((state) => ({
        preview: {
          ...state.preview,
          ...(patch.source ? { overrideInput: false } : {}),
          ...patch,
        },
      })),
    clearPreview: () => set({ preview: { source: "sample" } }),
  };
}
