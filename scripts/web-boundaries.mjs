import { dirname, relative, resolve, sep } from "node:path";

// Enforce dependencies against resolved paths, including nested relative imports.
export function checkWebImport(root, file, id) {
  const local = (p) => relative(root, p).split(sep).join("/");
  const source = local(file);
  const layer = source.split("/")[0];
  if (!["app", "features", "components", "lib"].includes(layer)) return;
  const target = id.startsWith(".")
    ? local(resolve(dirname(file), id)).replace(/\.[cm]?[jt]sx?$/, "")
    : id;
  const destination = target.split("/")[0];
  function reject(reason) {
    throw new Error(`${file} imports ${id}. ${reason}`);
  }
  if (destination === "app" && layer !== "app")
    reject("Route modules are entry points. Import the feature instead.");
  if (destination === "features" && (layer === "lib" || layer === "components"))
    reject("Shared web modules cannot depend on a feature.");
  if (layer === "lib" && destination === "components")
    reject("Keep web infrastructure independent of components.");
  if (
    (target === "axios" ||
      target === "next/headers" ||
      target === "lib/api/authorization") &&
    source !== "lib/api/client.ts"
  )
    reject("Keep authentication and transport in the API client.");
  if (target === "lib/api/client" && !source.startsWith("lib/api/"))
    reject("Use a server action instead of importing the HTTP client.");
  if (
    layer !== "lib" &&
    target.startsWith("lib/api/") &&
    !["lib/api/actions", "lib/api/credentials"].includes(target)
  )
    reject("Import the public action entry point.");
}
