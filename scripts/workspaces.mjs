import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const manifest = (dir) =>
  JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
export const workspaces = new Map();
for (const pattern of manifest(".").workspaces) {
  if (!pattern.endsWith("/*"))
    throw new Error(`Unsupported workspace pattern ${pattern}`);
  const root = dirname(pattern);
  for (const folder of readdirSync(root)) {
    const dir = join(root, folder);
    if (!existsSync(join(dir, "package.json"))) continue;
    const pkg = manifest(dir);
    if (workspaces.has(pkg.name))
      throw new Error(`Duplicate package ${pkg.name}`);
    workspaces.set(pkg.name, { ...pkg, dir });
  }
}

export function dependencies(name, stack = []) {
  const pkg = workspaces.get(name);
  if (!pkg) throw new Error(`Unknown workspace ${name}`);
  if (stack.includes(name))
    throw new Error(`Dependency cycle: ${[...stack, name].join(" -> ")}`);
  const result = new Set();
  for (const [child, range] of Object.entries(pkg.dependencies ?? {})) {
    if (!range.startsWith("workspace:")) continue;
    result.add(child);
    for (const dep of dependencies(child, [...stack, name])) result.add(dep);
  }
  return result;
}
