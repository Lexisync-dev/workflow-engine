import { expect, test } from "bun:test";
import {
  initialSession,
  sessionReducer,
} from "../features/workflow-editor/store/editor.store";

const version = {
  id: "w",
  versionNo: 3,
  versionId: "v",
  revision: 5,
  name: "Example",
  published: true,
};
const saved = sessionReducer(initialSession, {
  type: "saved",
  version,
  runId: "old",
});
test("edits detach worker results and isolate unsaved drafts from history", () => {
  const dirty = sessionReducer(saved, { type: "edit", name: "Changed" });
  expect(dirty).toMatchObject({
    runId: null,
    dirty: true,
    name: "Changed",
    version,
  });
  expect(
    sessionReducer(dirty, { type: "track", runId: "late", versionNo: 3 }),
  ).toBe(dirty);
  expect(
    sessionReducer(saved, { type: "track", runId: "other", versionNo: 2 }),
  ).toBe(saved);
});
test("preview and persisted run selection are mutually exclusive", () => {
  const preview = sessionReducer(saved, {
    type: "preview",
    result: { status: "succeeded" },
  });
  expect(preview.runId).toBeNull();
  const next = sessionReducer(preview, {
    type: "track",
    runId: "new",
    versionNo: 3,
  });
  expect(next).toMatchObject({ preview: null, runId: "new", dirty: false });
  expect(sessionReducer(next, { type: "reset", sample: false })).toEqual(
    initialSession,
  );
});
