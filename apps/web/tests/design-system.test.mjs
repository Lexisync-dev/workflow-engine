import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import * as UI from "@workflow/ui";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { examples, filterExamples } from "../features/design-system/examples";
import { Gallery } from "../features/design-system/Gallery";

test("all shared components have a unique live example and public import", () => {
  const dir = new URL(
    "../../../packages/ui/src/components/ui/",
    import.meta.url,
  );
  const names = readdirSync(dir)
    .filter((file) => file.endsWith(".tsx"))
    .map((file) => file.slice(0, -4).replaceAll("-", ""));
  const modules = { ResizablePanelGroup: "resizable", Toaster: "sonner" };
  const html = renderToStaticMarkup(createElement(Gallery));
  expect(
    examples.map(({ name }) => modules[name] ?? name.toLowerCase()).sort(),
  ).toEqual([...names, "statusbadge"].sort());
  for (const { name } of examples) {
    expect(Object.hasOwn(UI, name)).toBe(true);
    expect(html).toContain(`aria-label="Copy ${name} import"`);
  }
});
test("search supports labels and import names and respects the active category", () => {
  expect(
    filterExamples("Forms", " INPUT otp ").map((entry) => entry.name),
  ).toEqual(["InputOTP"]);
  expect(filterExamples("Layout", "InputOTP")).toEqual([]);
  expect(filterExamples("All", "toaster").map((entry) => entry.label)).toEqual([
    "Sonner",
  ]);
  expect(filterExamples("All", "")).toHaveLength(examples.length);
});
