import { expect, test } from "bun:test";
import { validateSync } from "class-validator";
import { PublishDto } from "../../src/modules/workflows/dto/publish.dto";
import { validateGraph } from "../../src/modules/workflows/workflow.validation";
import { createWorkflowFixture } from "../fixtures/workflow.fixture.mjs";

test("publication requires a positive integer revision", () => {
  const validate = (revision) =>
    validateSync(Object.assign(new PublishDto(), { revision }));
  expect(validate(1)).toHaveLength(0);
  for (const revision of [undefined, null, 0, -1, 1.2, "1"])
    expect(validate(revision)).toHaveLength(1);
});
test("drafts can contain incomplete trigger JSON but publication requires a connected valid graph", () => {
  validateGraph(createWorkflowFixture());
  validateGraph(createWorkflowFixture("{"), true);
  expect(() => validateGraph(createWorkflowFixture("{"))).toThrow();
  expect(() =>
    validateGraph({ ...createWorkflowFixture(), edges: [] }),
  ).toThrow();
});
