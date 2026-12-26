import { expect, test } from "bun:test";
import { QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { insertChoices } from "../features/workflow-builder/canvas/edge-insertion";
import { planDrop } from "../features/workflow-builder/canvas/palette-drop";
import { Inspector } from "../features/workflow-builder/inspector/Nodes";
import {
  insertionIssue,
  tile,
  wire,
} from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { validateCanvas } from "../features/workflow-builder/validation/validation";
import { createQueryClient } from "../lib/query/client";

test("switching trigger kind keeps edges, validates one root and supports undo", () => {
  const draft = {
    name: "Webhook",
    nodes: [tile("manual", "first", 0, 0), tile("output", "end", 300, 0)],
    edges: [wire("first", "end")],
  };
  const store = createBuilderStore(draft);
  const { actions } = store.getState();
  const hook = tile("webhook", "first", 0, 0);
  actions.select("first");
  actions.updateSelected(hook.data);
  const current = store.getState();
  expect(current.edges).toEqual(draft.edges);
  expect(validateCanvas(current.nodes, current.edges)).toMatchObject({
    valid: false,
    canSave: true,
  });
  actions.updateSelected({
    ...hook.data,
    config: { method: "GET", credentialId: crypto.randomUUID() },
  });
  expect(validateCanvas(store.getState().nodes, current.edges).valid).toBe(
    true,
  );
  expect(planDrop(current, "manual").type).toBe("blocked");
  expect(insertionIssue(current, draft)).toContain("one trigger");
  expect(insertChoices.some((n) => n.kind === "webhook")).toBe(false);
  expect(validateCanvas(current.nodes, [wire("end", "first")]).canSave).toBe(
    false,
  );
  actions.undo();
  actions.undo();
  expect(store.getState().nodes[0].data.kind).toBe("manual");
});
test("the inspector renders a captured event, active version and only webhook credentials", () => {
  const client = createQueryClient();
  const id = crypto.randomUUID();
  const version = {
    id,
    revision: 3,
    versionId: crypto.randomUUID(),
    versionNo: 2,
    published: true,
  };
  client.setQueryData(["credentials"], {
    enabled: true,
    credentials: [
      { name: "Inbound", kind: "webhook", id },
      { name: "Outbound", kind: "apiKey", id: crypto.randomUUID() },
    ],
  });
  client.setQueryData(["webhook", id, 3], {
    activeVersionId: crypto.randomUUID(),
    activeVersionNo: 1,
    liveUrl: "/webhooks/live/example",
    testUrl: "/webhooks/test/example",
    sample: { body: { example: 3 } },
  });
  const node = tile("webhook", "trigger", 0, 0);
  node.data.config.credentialId = id;
  const html = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(Inspector, {
        node,
        version,
        savedCurrent: true,
        onUseSample: () => {},
      }),
    ),
  );
  for (const text of [
    "Inbound",
    "Deactivate v1",
    "Activate v2",
    "Copy Production URL",
    "Copy Test URL",
    "Event captured",
    "Use for previews",
  ])
    expect(html).toContain(text);
  expect(html).not.toContain("Outbound");
  client.clear();
});
