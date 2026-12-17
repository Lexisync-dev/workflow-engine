import { expect, test } from "bun:test";
import { validateSync } from "class-validator";
import { PublishDto } from "../../src/common/dto/workflow.dto";
import { validateGraph } from "../../src/modules/workflows/workflow.validation";
import { workflow } from "../fixtures/workflow.mjs";

test("publication requires a positive integer revision", () => {
  const validate = (revision) =>
    validateSync(Object.assign(new PublishDto(), { revision }));
  expect(validate(1)).toHaveLength(0);
  for (const revision of [undefined, null, 0, -1, 1.2, "1"])
    expect(validate(revision)).toHaveLength(1);
});
test("drafts can contain incomplete trigger JSON but publication requires a connected valid graph", () => {
  validateGraph(workflow());
  validateGraph(workflow("{"), true);
  expect(() => validateGraph(workflow("{"))).toThrow();
  expect(() => validateGraph({ ...workflow(), edges: [] })).toThrow();
});
