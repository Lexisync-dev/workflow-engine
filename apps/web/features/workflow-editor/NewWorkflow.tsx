"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  type Creation,
  isDraftId,
  newPrefix,
  readDraft,
  type Template,
  templates,
} from "./utils/drafts";
import WorkflowEditor from "./WorkflowEditor";

export function NewWorkflow() {
  const [creation, setCreation] = useState<Creation | null>();
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const id = query.get("draft");
    const template = query.get("template");
    if (id !== null) {
      try {
        const restored = isDraftId(id)
          ? readDraft(localStorage.getItem(newPrefix + id))
          : null;
        if (restored && !restored.version && restored.dirty !== false) {
          setCreation({ key: newPrefix + id, restored });
          return;
        }
      } catch {
        /* The draft is inaccessible in this browser. */
      }
      setCreation(null);
      return;
    }
    setCreation({
      key: newPrefix + crypto.randomUUID(),
      template:
        template && Object.hasOwn(templates, template)
          ? (template as Template)
          : undefined,
    });
  }, []);
  if (creation === undefined)
    return <main aria-busy="true">Opening editor…</main>;
  if (!creation)
    return (
      <main>
        <p role="alert">
          This local draft is unavailable in this browser. It may already have
          been saved.
        </p>
        <Link href="/workflows">Back to workflows</Link>
      </main>
    );
  return <WorkflowEditor key={creation.key} creation={creation} />;
}
