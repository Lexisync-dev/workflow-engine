import { expect, test } from "bun:test";
import { eventInput } from "../src/event";

const delivery = {
  method: "POST",
  eventId: "order-1",
  requestId: "abc",
  query: { from: "orders" },
  body: { qty: 2 },
  json: true,
  secret: "synthetic-value",
};
test("event validation limits body, query, credentials and event identities", () => {
  for (const patch of [
    { eventId: "" },
    { eventId: "a b" },
    { json: false },
    { body: [] },
    { query: { key: ["a", "b"] } },
    { query: { token: "x" } },
    { body: { leak: delivery.secret } },
    { body: { a: "a".repeat(65536) } },
  ])
    expect(() => eventInput({ ...delivery, ...patch }, false)).toThrow();
  expect(eventInput({ ...delivery, eventId: "" }, true).body).toEqual({
    qty: 2,
  });
});
