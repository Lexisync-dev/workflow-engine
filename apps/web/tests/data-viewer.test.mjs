import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DataViewer, dataRows } from "../app/builder/DataViewer";

test("viewer preserves null and scalar rows and escapes field text", () => {
  expect(dataRows([null, false, 42, { ok: true }])).toEqual([
    { value: null },
    { value: false },
    { value: 42 },
    { ok: true },
  ]);
  const html = renderToStaticMarkup(
    createElement(DataViewer, {
      value: { payload: "<script>" },
      label: "Sample",
    }),
  );
  for (const name of ["Schema", "Table", "JSON", "&lt;script&gt;"])
    expect(html).toContain(name);
});

test("collapsed schema branches defer rendering their descendants", () => {
  const html = renderToStaticMarkup(
    createElement(DataViewer, {
      value: { group: { deep: "nested-value" } },
      label: "Sample",
    }),
  );
  expect(html).toContain("group");
  expect(html).not.toContain("nested-value");
});
