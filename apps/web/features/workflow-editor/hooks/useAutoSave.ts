import { useEffect, useState } from "react";
import type { EditorSession } from "../store/editor.store";
import { type Draft, wire } from "../utils/graph";
export const storageKey = "workflow-playground-v1";
export type LocalDraft = Draft & Partial<Omit<EditorSession, "preview">>;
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
      localStorage.setItem(draftKey, JSON.stringify(draft));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [draftKey, ready, nodes, edges, name, version, dirty, runId]);

  return saved;
}
