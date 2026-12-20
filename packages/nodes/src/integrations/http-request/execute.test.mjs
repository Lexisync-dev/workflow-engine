import { expect, test } from "bun:test";
import { definitions, validateNode } from "@workflow/node-definitions";
import {
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";
import { execute } from "./execute";
import { parseHttpTargets } from "./policy";

const base = { method: "GET", url: "https://api.example.test/v1/items" };
test("HTTP targets are exact, fail closed and require explicit authentication pairs", () => {
  expect(parseHttpTargets("[]", false)).toEqual([]);
  expect(parseHttpTargets(JSON.stringify([base]), false)[0]).toMatchObject({
    kind: null,
    response: "status",
  });
  for (const invalid of [
    { url: "http://127.0.0.1:8000/test" },
    { url: "https://example.test/?key=fixture" },
    { url: "https://user:pass@example.test/path" },
    { url: "https://example.test/path#part" },
    { url: "https://example.test/a/../b" },
    { url: "https://example.test/*", method: "*" },
    { method: "CONNECT" },
    { credentialId: crypto.randomUUID() },
    { kind: "bearer" },
    { secret: "fixture" },
    { response: "raw" },
  ])
    expect(() =>
      parseHttpTargets(JSON.stringify([{ ...base, ...invalid }]), false),
    ).toThrow("Invalid WORKFLOW_HTTP_TARGETS");
  expect(() => parseHttpTargets(JSON.stringify([base, base]), false)).toThrow();
  expect(previewHandlers.httpRequest).toBeUndefined();
  expect(replayableKinds.includes("httpRequest")).toBe(false);
  expect(retryableKinds.has("httpRequest")).toBe(false);
});
test("HTTP settings enforce JSON bodies and disallow credentials in URLs", () => {
  const check = (patch, draft = false) =>
    validateNode(
      {
        id: "call",
        kind: "httpRequest",
        config: { ...definitions.httpRequest.defaults, ...base, ...patch },
      },
      draft,
    );
  check({});
  check({ method: "POST", value: '{"amount":42}' });
  expect(() => check({ method: "POST", value: "not json" })).toThrow();
  expect(() => check({ url: "https://foo:bar@example.test/" }, true)).toThrow();
  expect(() => check({ credentialId: "plain-token" }, true)).toThrow();
  expect(() => check({ headers: "{}" }, true)).toThrow();
});
test("bounded requests reject redirects, invalid JSON, provider secrets, oversized responses and aborted work", async () => {
  let hits = 0;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(req) {
      hits++;
      switch (new URL(req.url).pathname) {
        case "/redirect":
          return Response.redirect(new URL("/done", req.url));
        case "/bad":
          return new Response("not json");
        case "/large":
          return Response.json({ data: "x".repeat(65537) });
        case "/provider":
          return Response.json({ access_token: "fixture" });
        case "/echo":
          return new Response('{"nested":["demo\\u002dsecret"]}', {
            headers: { "Content-Type": "application/json" },
          });
        case "/fail":
          return new Response("fixture", { status: 401 });
        case "/key":
          return Response.json({
            ok:
              req.headers.get("x-api-key") === "demo-secret" &&
              !req.headers.has("authorization"),
          });
        default:
          return Response.json({ ok: true });
      }
    },
  });
  try {
    const run = (path, patch = {}, signal, response = "json") => {
      const config = {
        ...definitions.httpRequest.defaults,
        url: new URL(path, server.url).href,
        credentialId: crypto.randomUUID(),
      };
      const ctx = {
        nodeKey: "call",
        attempt: 1,
        signal,
        config: { ...config, ...patch },
      };
      return execute(ctx, {
        targets: [{ ...config, kind: "apiKey", response }],
        authorize: (_, send) => send("demo-secret"),
      });
    };
    for (const path of [
      "/redirect",
      "/bad",
      "/large",
      "/echo",
      "/provider",
      "/fail",
    ])
      await expect(run(path)).rejects.toThrow("HTTP request failed.");
    expect(hits).toBe(6);
    await expect(run("/key", { method: "DELETE" })).rejects.toThrow();
    await expect(run("/key", { credentialId: "" })).rejects.toThrow();
    await expect(run("/key", {}, AbortSignal.abort())).rejects.toThrow();
    expect(hits).toBe(6);
    expect(await run("/key")).toEqual({
      out: { status: 200, body: { ok: true } },
    });
    expect(await run("/echo", {}, undefined, "status")).toEqual({
      out: { status: 200 },
    });
  } finally {
    server.stop(true);
  }
});
