import type { PlaygroundVersion } from "@workflow/contracts";
import { toast } from "@workflow/ui";
import { useEffect, useRef, useState } from "react";
import { cleanDraft, restore } from "../model/graph";
import { useBuilderStore } from "../stores/useBuilderStore";

const preference = "workflow:recovery:enabled";
export function recoveryKey(
  scope: string,
  version?: Pick<PlaygroundVersion, "id" | "revision">,
) {
  return `workflow:recovery:v1:${version ? `${version.id}:${version.revision}` : scope}`;
}

export function useDraftRecovery(scope: string, version?: PlaygroundVersion) {
  const [enabled, enable] = useState(false);
  const cancelWrite = useRef<(() => void) | null>(null);
  const checked = useRef("");
  const key = recoveryKey(scope, version);
  const dirty = useBuilderStore((s) => s.dirty);
  const recover = useBuilderStore((s) => s.actions.recover);
  const name = useBuilderStore((s) => s.name);
  const nodes = useBuilderStore((s) => s.nodes);
  const edges = useBuilderStore((s) => s.edges);
  const annotations = useBuilderStore((s) => s.annotations);
  useEffect(() => {
    if (checked.current === key) return;
    checked.current = key;
    try {
      const active = sessionStorage.getItem(preference) === "yes";
      enable(active);
      const text = active && sessionStorage.getItem(key);
      if (!text) return;
      const copy = restore(text);
      if (
        window.confirm(
          `Recover unsaved changes to “${copy.name}” in this tab? Cancel discards the recovery copy.`,
        )
      )
        recover(copy);
      else sessionStorage.removeItem(key);
    } catch {
      toast.error("Could not read the tab recovery copy.");
      enable(false);
    }
  }, [key, recover]);
  useEffect(() => {
    if (!enabled) return;
    if (!dirty) {
      try {
        sessionStorage.removeItem(key);
      } catch {
        enable(false);
      }
      return;
    }
    function write() {
      try {
        sessionStorage.setItem(
          key,
          JSON.stringify(cleanDraft({ name, nodes, edges, annotations })),
        );
      } catch {
        toast.error("Draft recovery unavailable. Save your edits manually.");
        enable(false);
      }
    }
    const timer = window.setTimeout(write, 500);
    window.addEventListener("pagehide", write);
    const cancel = () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", write);
    };
    cancelWrite.current = cancel;
    return cancel;
  }, [enabled, dirty, key, name, nodes, edges, annotations]);
  function clear() {
    cancelWrite.current?.();
    try {
      sessionStorage.removeItem(key);
    } catch {
      toast.warning("Could not clear the tab recovery copy.");
    }
  }
  function toggle(next: boolean) {
    try {
      sessionStorage.setItem(preference, next ? "yes" : "no");
      enable(next);
      if (!next) clear();
    } catch {
      toast.error("Tab storage is unavailable.");
    }
  }
  return { enabled, toggle, clear };
}
