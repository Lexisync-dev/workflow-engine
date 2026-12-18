import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Home from "../app/page";
import { authorization } from "../lib/api/authorization";

test("the root renders independently of the workflow API", () => {
  const html = renderToStaticMarkup(createElement(Home));
  expect(html).toContain("Workflow Engine");
  expect(html).toContain("Preview components");
  expect(html).toContain('aria-label="Toggle color theme"');
});

test("the production guard accepts caller credentials only", () => {
  const token = "a".repeat(32);
  const basic = Buffer.from(`workflow:${token}`).toString("base64");
  expect(authorization(null)).toBeUndefined();
  expect(authorization("Bearer short")).toBeUndefined();
  expect(authorization(`Basic ${basic}`)).toBe(`Bearer ${token}`);
  expect(authorization(`Bearer ${token}`)).toBe(`Bearer ${token}`);
});
