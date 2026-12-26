import { expect, test } from "bun:test";
import { checkWebImport } from "./web-boundaries.mjs";

const check = (file, id) => checkWebImport("apps/web", `apps/web/${file}`, id);
test("pages compose features, shared modules stay independent of route and feature internals", () => {
  check("app/builder/page.tsx", "../../features/workflow-builder/Builder");
  check(
    "features/settings/Settings.tsx",
    "../../components/layout/WorkspaceShell",
  );
  for (const [file, path] of [
    ["features/analytics/Analytics.tsx", "../../app/builder/page"],
    ["components/layout/Commands.tsx", "../../features/workflows/library"],
    ["lib/query/useApi.ts", "../../components/providers/QueryProvider"],
    ["lib/stores/preferences.ts", "../../app/layout.tsx"],
  ])
    expect(() => check(file, path)).toThrow();
});
test("web access to transport and authorization is confined to API infrastructure", () => {
  check("lib/api/client.ts", "next/headers");
  check("lib/api/executions.ts", "./client");
  check("features/executions/Executions.tsx", "../../lib/api/actions");
  for (const id of [
    "axios",
    "next/headers",
    "../../lib/api/client",
    "../../lib/api/authorization",
    "../../lib/api/executions",
  ])
    expect(() => check("features/workflows/WorkflowLibrary.tsx", id)).toThrow();
});
