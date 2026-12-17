import { expect, test } from "bun:test";
import { RevisionPipe } from "../../src/common/pipes/revision.pipe";
import { validateGraph } from "../../src/modules/workflows/workflow.validation";
import { workflow } from "../fixtures/workflow.mjs";

test("revision validation preserves draft graph properties and rejects missing revisions", () => {
  const pipe = new RevisionPipe();
  const draft = { ...workflow(), revision: 1 };
  expect(pipe.transform(draft)).toBe(draft);
  for (const revision of [undefined, null, 0, -1, 1.2, "1"])
    expect(() => pipe.transform({ revision })).toThrow();
});
test("drafts can contain incomplete trigger JSON but publication requires a connected valid graph", () => {
  validateGraph(workflow());
  validateGraph(workflow("{"), true);
  expect(() => validateGraph(workflow("{"))).toThrow();
  expect(() => validateGraph({ ...workflow(), edges: [] })).toThrow();
});
