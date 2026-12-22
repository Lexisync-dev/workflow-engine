import { expect, test } from "bun:test";
import { WebhookReplies } from "../src/webhook-replies";

const signal = new AbortController().signal;
test("timeout and disconnect stop waiting without modifying the run", async () => {
  const blocked = Promise.withResolvers();
  const replies = new WebhookReplies({ query: () => blocked.promise }, 20);
  expect(await replies.wait("id", "key", signal)).toBeUndefined();
  blocked.resolve([{ status: "running", reply: null }]);
  const cancel = new AbortController();
  const waiting = new WebhookReplies({
    query: async () => [{ status: "queued", reply: null }],
  }).wait("id", "key", cancel.signal);
  cancel.abort();
  expect(await waiting).toBeUndefined();
});
test("skipped and suspended responses fall back, failed and cancelled runs expose no internals", async () => {
  for (const status of ["waiting", "succeeded", "failed", "cancelled"]) {
    const replies = new WebhookReplies({
      query: async () => [{ status, reply: null }],
    });
    const result = replies.wait("id", "node", signal);
    if (status === "failed" || status === "cancelled")
      await expect(result).rejects.toMatchObject({ status: 502 });
    else expect(await result).toBeUndefined();
  }
});
