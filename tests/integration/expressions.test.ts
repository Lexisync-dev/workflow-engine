import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { WorkflowRunEntity } from "@workflow/database";
import { executeLeased } from "@workflow/orchestrator";
import { jobName } from "@workflow/queue";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { RunQueueService } from "../../apps/api/src/infrastructure/queue/run-queue.service";
import { ExecutionEngineService } from "../../apps/api/src/modules/executions/services/execution-engine.service";
import { processRun } from "../../apps/worker/src/processors/workflow.processor";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();

test("expressions resolve in preview and on a published worker run", async () => {
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    configureHttp(app, { production: false });
    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();
    const post = (path: string, body: unknown) =>
      fetch(`${url}/playground/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const node = (
      id: string,
      kind: string,
      config: Record<string, string>,
    ) => ({ id, kind, config });
    const nodes = [
      node("order", "manual", { json: '{"total":8,"a}}b":3,"min":20}' }),
      node("scale", "math", {
        field: "total",
        operator: "multiply",
        valueMode: "expression",
        value: '{{ $json["a}}b"] }}',
      }),
      node("check", "condition", {
        field: "total",
        operator: "gte",
        valueMode: "expression",
        value: "{{ $json.min }}",
      }),
      node("receipt", "set", {
        field: "receipt",
        valueMode: "expression",
        value:
          "{{ $node['order'].json.total }} to {{ $json.total }} / {{ $execution.id }}",
      }),
      node("legacy", "set", { field: "literal", value: "{{ $json.total }}" }),
    ];
    const edges = nodes.slice(1).map(({ id }, i) => ({
      source: nodes[i].id,
      target: id,
      sourcePort: i === 2 ? "yes" : "out",
    }));
    const preview = await post("execute", { nodes, edges });
    const testResult = await preview.json();
    expect(testResult.executionId).toBeString();
    expect(testResult).toMatchObject({
      status: "succeeded",
      output: {
        legacy: {
          out: {
            total: 24,
            literal: "{{ $json.total }}",
            receipt: `8 to 24 / ${testResult.executionId}`,
          },
        },
      },
    });
    const draft = {
      name: "Expressions",
      nodes: nodes.map((n) => ({ ...n, x: 0, y: 0, label: n.id })),
      edges,
    };
    const { id, revision, versionId } = await (
      await post("workflows", draft)
    ).json();
    const reopened = await (
      await fetch(`${url}/playground/workflows/${id}`)
    ).json();
    expect(reopened.nodes).toContainEqual(
      expect.objectContaining({ id: "scale", config: nodes[1].config }),
    );
    expect((await post(`workflows/${id}/publish`, { revision })).status).toBe(
      201,
    );
    const runs = app.get(DataSource).getRepository(WorkflowRunEntity);
    const run = await app.get(ExecutionEngineService).enqueue(versionId);
    const execute = (runId: string, interruptMath = false) =>
      processRun(
        {
          execute: (key, handlers) =>
            executeLeased(
              runs,
              key,
              interruptMath
                ? {
                    ...handlers,
                    math: () => {
                      throw new Error("Temporary failure");
                    },
                  }
                : handlers,
            ),
        },
        { id: runId, name: jobName, data: { runId } },
      );
    await execute(run.id);
    expect(await runs.findOneByOrFail({ id: run.id })).toMatchObject({
      status: "succeeded",
      output: {
        legacy: {
          out: { receipt: `8 to 24 / ${run.id}`, literal: "{{ $json.total }}" },
        },
      },
    });
    // Deliver jobs explicitly to simulate one transient failure after the trigger.
    app.get(RunQueueService).dispatch = async () => {};
    const history = `workflows/${id}/runs`;
    const rerun = await (
      await post(`${history}/${run.id}/rerun`, {
        input: { total: 9, "a}}b": 4, min: 20 },
      })
    ).json();
    await execute(rerun.runId);
    expect(await runs.findOneByOrFail({ id: rerun.runId })).toMatchObject({
      status: "succeeded",
      output: { legacy: { out: { receipt: `9 to 36 / ${rerun.runId}` } } },
    });
    const interrupted = await (
      await post(`${history}/${run.id}/rerun`, {})
    ).json();
    await execute(interrupted.runId, true);
    const retry = await (
      await post(`${history}/${interrupted.runId}/retry`, {})
    ).json();
    await execute(retry.runId);
    expect(await runs.findOneByOrFail({ id: retry.runId })).toMatchObject({
      status: "succeeded",
      output: { legacy: { out: { receipt: `8 to 24 / ${retry.runId}` } } },
    });
    for (const value of [
      "{{ $json.total() }}",
      "{{ $node['legacy'].json }}",
      "{{ $node['missing'].json }}",
    ]) {
      nodes[3].config.value = value;
      expect((await post("execute", { nodes, edges })).status).toBe(400);
    }
  } finally {
    await app.close();
  }
});
