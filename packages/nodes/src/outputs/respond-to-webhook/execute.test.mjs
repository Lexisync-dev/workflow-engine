import { expect, test } from "bun:test";
import { definitions, validateNode } from "@workflow/node-definitions";
import { execute } from "./execute";

const kind = "respondToWebhook";
const defaults = definitions[kind].defaults;
function validate(settings) {
  validateNode(
    { id: "reply", kind, config: { ...defaults, ...settings } },
    false,
  );
}
test("responses preserve falsy JSON and reject invalid status, oversized data and unsafe headers", () => {
  for (const value of ["null", "0", "false"])
    expect(execute({ config: { ...defaults, value } }).out.body).toEqual(
      JSON.parse(value),
    );
  for (const status of ["100", "204", "205", "301", "600", "200 OK"])
    expect(() => validate({ status })).toThrow();
  for (const headers of [
    { "Set-Cookie": "x" },
    { Location: "example" },
    { "X-Workflow-a": "a\r\nb" },
    { "X-Workflow-a": "a", "x-workflow-a": "b" },
  ])
    expect(() => validate({ headers: JSON.stringify(headers) })).toThrow();
  expect(() => validate({ value: "not json" })).toThrow();
  expect(() =>
    validate({ value: JSON.stringify("é".repeat(33000)) }),
  ).toThrow();
});
