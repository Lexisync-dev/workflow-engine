"use client";
import type { SavedPlayground } from "@workflow/contracts";
import { ReactFlowProvider } from "@xyflow/react";
import { useEffect, useState } from "react";
import { Editor } from "./Editor";
import { draftKey, example, fromDraft, restore, tile } from "./model/graph";
import { orderStarter } from "./model/order-starter";
import { createBuilderStore } from "./stores/builder-store";
import { usePalettePreferences } from "./stores/palette-preferences";
import { BuilderStoreContext } from "./stores/useBuilderStore";
export type Source = {
  saved?: SavedPlayground;
  starter?: "new" | "order-starter";
};
export function Builder(source: Source) {
  const [compact, setCompact] = useState<boolean>();
  useEffect(() => {
    const media = window.matchMedia("(max-width: 920px)");
    const sync = () => setCompact(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  if (compact === undefined)
    return (
      <main className="grid min-h-dvh place-items-center" aria-busy="true">
        Opening builder…
      </main>
    );
  return (
    <ReactFlowProvider>
      <Workspace
        key={source.saved?.id ?? source.starter ?? "local"}
        compact={compact}
        {...source}
      />
    </ReactFlowProvider>
  );
}
function Workspace({ compact, saved, starter }: { compact: boolean } & Source) {
  const [initial] = useState(() => {
    if (saved) return fromDraft(saved);
    if (starter === "order-starter") return orderStarter();
    if (starter === "new")
      return {
        name: "Untitled workflow",
        nodes: [tile("manual", "trigger", 0, 0)],
        edges: [],
      };
    try {
      const text = localStorage.getItem(draftKey);
      if (text) return restore(text);
    } catch {
      return null;
    }
    return example();
  });
  const [store] = useState(() =>
    createBuilderStore(
      initial ?? example(),
      "results",
      usePalettePreferences.getState().record,
    ),
  );
  return (
    <BuilderStoreContext.Provider value={store}>
      <Editor
        compact={compact}
        starter={starter}
        saved={saved}
        failed={!initial}
      />
    </BuilderStoreContext.Provider>
  );
}
