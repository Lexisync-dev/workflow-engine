import { cpSync } from "node:fs";
import { join } from "node:path";
import { dependencies, workspaces } from "./workspaces.mjs";

// Generate the install layer separately so changes to source files don't invalidate it.
const target = process.argv[2];
if (target === "manifests") {
  for (const { dir } of workspaces.values()) {
    const file = join(dir, "package.json");
    cpSync(file, join("/manifests", file));
  }
} else {
  for (const name of dependencies(`@workflow/${target}`)) {
    const { dir } = workspaces.get(name);
    if (!dir.startsWith("packages/"))
      throw new Error(`Invalid runtime dependency: ${name}`);
    for (const file of ["src", "tsconfig.json"]) {
      cpSync(join(dir, file), join("/runtime", dir, file), { recursive: true });
    }
  }
}
