import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { handlers } from "@workflow/nodes";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { ExecutionEngineService } from "../../apps/api/src/modules/executions/services/execution-engine.service";

import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("history preserves merge input order and all attempts after retry", async () => {
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    {
      bodyParser: false,
      logger: false,
      abortOnError: false,
    },
  );
  try {
    configureHttp(app, { production: false });
    await app.listen(0, "127.0.0.1");
    const url = `${await app.getUrl()}/playground/workflows`;
    const post = (path: string, body: unknown) =>
      fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then((r) => r.json());
    const node = (
      id: string,
      kind: string,
      config: Record<string, string> = {},
    ) => ({ id, kind, config, label: id, x: 0, y: 0 });
    const draft = await post(url, {
      name: "Parallel review",
      nodes: [
        node("start", "manual", { json: "{}" }),
        node("a", "set", { field: "v", value: "1" }),
        node("b", "set", { field: "v", value: "2" }),
        node("join", "merge"),
      ],
      edges: [
        ["start", "b"],
        ["b", "join"],
        ["start", "a"],
        ["a", "join"],
      ].map(([source, target]) => ({ source, target, sourcePort: "out" })),
    });
    const path = `${url}/${draft.id}`;
    await post(`${path}/publish`, { revision: draft.revision });
    const engine = app.get(ExecutionEngineService);
    const run = await engine.enqueue(draft.versionId);
    await engine.execute(
      run.id,
      {
        ...handlers,
        merge: (ctx) => {
          if (ctx.attempt === 1) throw new Error("private handler error");
          return handlers.merge(ctx);
        },
      },
      { maxAttempts: 2, maxConcurrency: 2 },
    );
    const detail = await fetch(`${path}/runs/${run.id}`).then((r) => r.json());
    const join = detail.nodes.at(-1);
    expect(join.inputs).toEqual([
      { source: "a", sourcePort: "out", value: { v: 1 } },
      { source: "b", sourcePort: "out", value: { v: 2 } },
    ]);
    expect(join.attempts).toEqual([
      expect.objectContaining({ status: "failed", attempt: 1, output: null }),
      expect.objectContaining({
        status: "succeeded",
        attempt: 2,
        output: { out: { v: 2 } },
      }),
    ]);
    expect(JSON.stringify(detail)).not.toContain("private handler error");
  } finally {
    await app.close();
  }
});
