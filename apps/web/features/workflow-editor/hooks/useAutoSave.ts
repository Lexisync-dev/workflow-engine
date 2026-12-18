import { useEffect, useState } from "react";
import { type EditorSession, initialSession } from "../store/editor.store";
import { type LocalDraft, newPrefix } from "../utils/drafts";
import { type Draft, wire } from "../utils/graph";
export function useAutoSave({
  draftKey,
  ready,
  nodes,
  edges,
  name,
  version,
  dirty,
  runId,
}: Draft &
  Omit<EditorSession, "preview"> & { ready: boolean; draftKey: string }) {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const draft: LocalDraft = {
      name,
      version,
      dirty,
      runId,
      nodes: nodes.map(({ id, data, position }) => ({
        id,
        data,
        position,
        type: "tile",
      })),
      edges: edges.map((e) =>
        wire(e.source, e.target, e.sourceHandle ?? "out"),
      ),
    };
    try {
      const creating = draftKey.startsWith(newPrefix);
      if (
        creating &&
        (!dirty ||
          (!nodes.length &&
            name === initialSession.name &&
            !localStorage.getItem(draftKey)))
      )
        return;
      localStorage.setItem(draftKey, JSON.stringify(draft));
      if (
        creating &&
        !new URLSearchParams(window.location.search).has("draft")
      ) {
        window.history.replaceState(
          null,
          "",
          `/workflows/new?draft=${draftKey.slice(newPrefix.length)}`,
        );
      }
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [draftKey, ready, nodes, edges, name, version, dirty, runId]);

  return saved;
}
