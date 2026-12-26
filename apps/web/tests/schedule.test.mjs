import { expect, test } from "bun:test";
import { QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Inspector } from "../features/workflow-builder/inspector/Nodes";
import { tile, wire } from "../features/workflow-builder/model/graph";
import { validateCanvas } from "../features/workflow-builder/validation/validation";
import { createQueryClient } from "../lib/query/client";

test("schedule inspector distinguishes an active version from the edited preview", () => {
  const client = createQueryClient();
  const node = tile("schedule", "timer", 0, 0);
  const version = {
    id: crypto.randomUUID(),
    revision: 4,
    versionNo: 2,
    versionId: crypto.randomUUID(),
    published: true,
  };
  client.setQueryData(["schedule", version.id, 4], {
    activeVersionNo: 1,
    activeVersionId: crypto.randomUUID(),
    nextAt: "2027-01-01T09:00:00Z",
  });
  const html = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(Inspector, { node, version, savedCurrent: true }),
    ),
  );
  expect(html).toContain("Activate schedule v2");
  expect(html).toContain("Deactivate schedule v1");
  expect(html.match(/<time /g)).toHaveLength(5);
  const validate = () =>
    validateCanvas(
      [node, tile("output", "end", 300, 0)],
      [wire("timer", "end")],
    );
  expect(validate().valid).toBe(true);
  node.data.config.cron = "bad";
  expect(validate().valid).toBe(false);
  client.clear();
});
