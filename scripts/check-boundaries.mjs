import { readdirSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import ts from "typescript";
import { dependencies, workspaces } from "./workspaces.mjs";

const browserSafe = new Set(
  ["types", "contracts", "graph", "node-definitions", "ui"].map(
    (name) => `@workflow/${name}`,
  ),
);
const serverOnly = /^(?:@nestjs|typeorm|bullmq|pg|ioredis)(?:\/|$)/;
const ignored = new Set([
  "node_modules",
  ".next",
  ".turbo",
  "dist",
  "coverage",
]);
function* sources(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const file = join(dir, entry.name);
    if (entry.isDirectory()) yield* sources(file);
    else if (/\.[cm]?[jt]sx?$/.test(file)) yield file;
  }
}

for (const [name, pkg] of workspaces) {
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
      if (
        id.startsWith(".") &&
        !resolve(dirname(file), id).startsWith(resolve(pkg.dir) + sep)
      )
        throw new Error(`${file} imports outside its workspace: ${id}`);
      if (
        id.startsWith("@workflow/") &&
        (!workspaces.has(id) ||
          !pkg.dependencies?.[id]?.startsWith("workspace:"))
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
