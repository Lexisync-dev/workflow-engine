import { setTimeout as delay } from "node:timers/promises";
import {
  object,
  responseBody,
  responseHeaders,
  responseStatus,
} from "@workflow/node-definitions";
import type { Json, RunStatus } from "@workflow/types";
import type { DataSource } from "typeorm";
import { WebhookError } from "./event";

interface Snapshot {
  status: RunStatus;
  reply: Json;
}
export class WebhookReplies {
  private active = 0;
  constructor(
    private readonly db: DataSource,
    private readonly timeoutMs = 10000,
  ) {}
  // Poll outside the admission transaction. No locks or pooled connections are held between reads.
  async wait(runId: string, nodeKey: string, client: AbortSignal) {
    if (this.active >= 32 || client.aborted) return;
    const timeout = new AbortController();
    const signal = AbortSignal.any([client, timeout.signal]);
    const timer = setTimeout(() => timeout.abort(), this.timeoutMs);
    try {
      // Even a slow database query cannot hold the caller beyond the reply deadline.
      return await Promise.race([
        this.poll(runId, nodeKey, signal),
        new Promise<undefined>((resolve) =>
          signal.addEventListener("abort", () => resolve(undefined), {
            once: true,
          }),
        ),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
  private async poll(runId: string, nodeKey: string, signal: AbortSignal) {
    this.active++;
    try {
      let interval = 50;
      while (!signal.aborted) {
        const [row]: Snapshot[] = await this.db.query(
          `
 SELECT r.status,a.output->'out' AS reply
 FROM workflow_runs r LEFT JOIN node_attempts a
 ON a.run_id=r.id AND a.node_key=$2 AND a.status='succeeded'
 WHERE r.id=$1`,
          [runId, nodeKey],
        );
        if (signal.aborted || !row) return;
        if (object(row.reply) && Object.hasOwn(row.reply, "body")) {
          return {
            status: responseStatus(String(row.reply.status)),
            headers: responseHeaders(row.reply.headers),
            body: responseBody(row.reply.body),
          };
        }
        if (row.status === "failed" || row.status === "cancelled")
          throw new WebhookError(502, "Workflow did not produce a response.");
        if (row.status !== "running" && row.status !== "queued") return;
        await delay(interval, undefined, { signal }).catch(() => {});
        interval = Math.min(500, interval * 2);
      }
    } finally {
      this.active--;
    }
  }
}
