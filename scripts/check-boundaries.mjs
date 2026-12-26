import { readdirSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import ts from "typescript";
import { checkWebImport } from "./web-boundaries.mjs";
import { dependencies, workspaces } from "./workspaces.mjs";

const browserSafe = new Set(
  [
    "types",
    "contracts",
    "graph",
    "node-definitions",
    "ui",
    "items",
    "conditions",
    "errors",
    "data-viewer",
    "expression-editor",
    "expressions",
  ].map((name) => `@workflow/${name}`),
);
const serverOnly = /^(?:@nestjs|typeorm|bullmq|pg|ioredis)(?:\/|$)/;
const ignored = new Set([
  "node_modules",
  ".next",
  ".turbo",
  "dist",
  "coverage",
  "documentation",
]);
function* sources(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const file = join(dir, entry.name);
    if (entry.isDirectory()) yield* sources(file);
    else if (/\.[cm]?[jt]sx?$/.test(file)) yield file;
  }
}

const allowed = {
  types: [],
  logger: [],
  observability: ["logger"],
  config: ["types"],
  graph: [],
  items: ["types", "conditions"],
  conditions: [],
  errors: [],
  fsm: ["types"],
  contracts: ["types", "node-definitions", "graph"],
  expressions: ["types"],
  "node-definitions": ["errors", "items", "conditions", "types", "expressions"],
  engine: ["errors", "types", "graph", "fsm"],
  nodes: [
    "conditions",
    "errors",
    "items",
    "types",
    "engine",
    "node-definitions",
    "expressions",
  ],
  database: ["types", "engine", "fsm", "config"],
  credentials: ["contracts", "database"],
  triggers: [
    "contracts",
    "credentials",
    "database",
    "node-definitions",
    "types",
  ],
  queue: ["logger", "observability", "types", "config"],
  ui: ["types"],
  "data-viewer": ["expressions", "ui"],
  "expression-editor": ["expressions", "graph", "node-definitions", "ui"],
  web: [
    "expression-editor",
    "data-viewer",
    "types",
    "contracts",
    "graph",
    "node-definitions",
    "ui",
    "items",
    "expressions",
  ],
  orchestrator: [
    "credentials",
    "logger",
    "observability",
    "config",
    "engine",
    "database",
    "nodes",
  ],
  worker: [
    "logger",
    "observability",
    "orchestrator",
    "engine",
    "nodes",
    "database",
    "queue",
    "config",
  ],
};
for (const [name, pkg] of workspaces) {
  const permitted = allowed[name.slice("@workflow/".length)];
  for (const [id, range] of Object.entries(pkg.dependencies ?? {})) {
    if (!id.startsWith("@workflow/")) continue;
    if (!range.startsWith("workspace:") || !workspaces.has(id))
      throw new Error(`Unknown internal dependency ${id} in ${name}`);
    if (permitted && !permitted.includes(id.slice("@workflow/".length)))
      throw new Error(`${name} cannot depend on ${id}`);
  }
  const browser = name === "@workflow/web" || browserSafe.has(name);
  for (const dep of dependencies(name)) {
    if (!workspaces.get(dep).dir.startsWith("packages/"))
      throw new Error(`${name} depends on ${dep}`);
    if (browser && !browserSafe.has(dep))
      throw new Error(`${name} exposes ${dep} to browsers`);
  }
  if (pkg.dir.startsWith("tests/")) continue;
  for (const file of sources(pkg.dir)) {
    const { importedFiles } = ts.preProcessFile(
      await Bun.file(file).text(),
      true,
      true,
    );
    for (const { fileName: id } of importedFiles) {
      if (name === "@workflow/web") checkWebImport(pkg.dir, file, id);
      if (
        id.startsWith(".") &&
        !resolve(dirname(file), id).startsWith(resolve(pkg.dir) + sep)
      )
        throw new Error(`${file} imports outside its workspace: ${id}`);
      // Resolve the owning workspace for exported component subpaths.
      const workspaceId = /^@workflow\/ui\/components\/[a-z-]+$/.test(id)
        ? "@workflow/ui"
        : id;
      if (
        id.startsWith("@workflow/") &&
        (!workspaces.has(workspaceId) ||
          !pkg.dependencies?.[workspaceId]?.startsWith("workspace:"))
      )
        throw new Error(
          `${file} must use a declared workspace's public entry point: ${id}`,
        );
      if (browser && serverOnly.test(id))
        throw new Error(`${file} imports server dependency ${id}`);
    }
  }
}
console.log(`Checked boundaries for ${workspaces.size} workspaces`);
