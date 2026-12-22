import { expect, test } from "bun:test";
import { graphIssues } from "@workflow/contracts";
import { serialize } from "../app/builder/graph";
import { templates } from "../app/templates/catalog";

for (const t of templates)
  test(`${t.create().name} creates independent valid manual graphs`, () => {
    const draft = t.create();
    expect(graphIssues(serialize(draft))).toEqual([]);
    expect(draft.nodes[0].data.kind).toBe("manual");
    draft.nodes.pop();
    expect(t.create().nodes.length).toBeGreaterThan(draft.nodes.length);
  });
