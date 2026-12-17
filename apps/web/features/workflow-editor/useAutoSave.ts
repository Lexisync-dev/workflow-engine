import { useEffect, useState } from "react";
import { type Draft, wire } from "./graph";
import type { EditorSession } from "./session";
export const storageKey = "workflow-playground-v1";
export type LocalDraft = Draft & Partial<Omit<EditorSession, "preview">>;
export function useAutoSave({
  ready,
  nodes,
  edges,
  name,
  version,
  dirty,
  runId,
}: Draft & Omit<EditorSession, "preview"> & { ready: boolean }) {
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
      localStorage.setItem(storageKey, JSON.stringify(draft));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [ready, nodes, edges, name, version, dirty, runId]);

  return saved;
}
