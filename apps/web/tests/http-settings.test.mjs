import { expect, test } from "bun:test";
import { QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Inspector } from "../features/workflow-builder/inspector/Nodes";
import { tile } from "../features/workflow-builder/model/graph";
import { createQueryClient } from "../lib/query/client";

test("the HTTP inspector offers only approved active credentials and shows POST body settings", () => {
  const node = tile("httpRequest", "send", 0, 0);
  const url = "https://example.test/orders";
  const id = crypto.randomUUID(),
    revoked = crypto.randomUUID();
  const client = createQueryClient();
  const view = () =>
    renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client },
        createElement(Inspector, { node }),
      ),
    );
  client.setQueryData(["http-targets"], { targets: [] });
  client.setQueryData(["credentials"], {
    enabled: true,
    credentials: [
      { id, name: "Approved", kind: "bearer" },
      { id: revoked, name: "Expired", kind: "bearer", revokedAt: "yesterday" },
      { id: crypto.randomUUID(), name: "Other account", kind: "apiKey" },
    ],
  });
  expect(view()).toContain("No endpoints configured");
  expect(view()).not.toContain("JSON body");
  client.setQueryData(["http-targets"], {
    targets: [id, revoked].map((credentialId) => ({
      credentialId,
      method: "POST",
      kind: "bearer",
      url,
      response: "json",
    })),
  });
  Object.assign(node.data.config, {
    url,
    method: "POST",
    credentialId: id,
    value: "{}",
  });
  const html = view();
  expect(html).toContain("Approved");
  expect(html).not.toContain("Expired");
  expect(html).not.toContain("Other account");
  expect(html).toContain("JSON body");
  expect(html).toContain("Returns status and JSON body");
  client.clear();
});
