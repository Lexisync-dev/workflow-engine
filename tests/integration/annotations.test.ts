import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import type { CanvasAnnotation } from "@workflow/contracts";
import { readGraph, WorkflowVersionEntity } from "@workflow/database";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();

test("canvas metadata survives saves and publication without entering execution graphs", async () => {
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    configureHttp(app, { production: false });
    await app.listen(0, "127.0.0.1");
    const url = `${await app.getUrl()}/playground/workflows`;
    const send = (method: string, path: string, body: unknown) =>
      fetch(url + path, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    const note: CanvasAnnotation = {
      type: "note",
      id: "note",
      text: "Check input",
      color: "amber",
      x: 1,
      y: -30,
      width: 264,
      height: 172,
    };
    const group: CanvasAnnotation = {
      type: "group",
      id: "frame",
      title: "Intake",
      nodeIds: ["start", "finish"],
      color: "sky",
    };
    const draft = {
      name: "Annotated",
      nodes: [
        {
          id: "start",
          label: "Start",
          kind: "manual",
          config: { json: "{}" },
          x: 0,
          y: 0,
        },
        {
          id: "finish",
          label: "Finish",
          kind: "output",
          config: {},
          x: 300,
          y: 0,
        },
      ],
      edges: [{ source: "start", target: "finish", sourcePort: "out" }],
    };
    for (const annotations of [
      null,
      [{ ...group, nodeIds: ["start", "missing"] }],
      [note, note],
      [{ ...note, width: 0 }],
      [{ ...note, text: "x".repeat(2001) }],
      [group, { ...group, id: "other" }],
    ]) {
      expect((await send("POST", "", { ...draft, annotations })).status).toBe(
        400,
      );
    }
    const response = await send("POST", "", {
      ...draft,
      annotations: [note, group],
    });
    expect(response.status).toBe(201);
    const { id, revision, versionId } = await response.json();
    const load = async () => (await fetch(`${url}/${id}`)).json();
    expect((await load()).annotations).toEqual([note, group]);
    const updated = [{ ...note, text: "Revised" }, group];
    const saved = await send("PUT", `/${id}`, {
      ...draft,
      revision,
      annotations: updated,
    });
    expect(saved.status).toBe(200);
    const published = await send("POST", `/${id}/publish`, {
      revision: (await saved.json()).revision,
    });
    expect(published.status).toBe(201);
    const base = `${await app.getUrl()}/playground`;
    const queued = await fetch(`${base}/versions/${versionId}/runs`, {
      method: "POST",
    });
    const { runId } = await queued.json();
    expect(runId).toBeTruthy();
    const feed = async (query: string) =>
      (await fetch(`${base}/runs?${query}`)).json();
    const page = await feed(`workflowId=${id}&status=queued`);
    expect(page.runs).toEqual([
      expect.objectContaining({
        workflowId: id,
        workflowName: draft.name,
        id: runId,
        versionId,
        status: "queued",
      }),
    ]);
    expect(page.runs[0]).not.toHaveProperty("input");
    expect((await feed(`before=${runId}`)).runs).toEqual([]);
    expect((await feed("status=failed")).runs).toEqual([]);
    expect((await feed("until=2000-01-01T00:00:00Z")).runs).toEqual([]);
    expect((await fetch(`${base}/runs?status=bad`)).status).toBe(400);
    expect((await load()).annotations).toEqual(updated);
    const db = app.get(DataSource);
    expect(await readGraph(db.manager, versionId)).not.toHaveProperty(
      "annotations",
    );
    await expect(
      db.query("UPDATE workflow_versions SET annotations='[]' WHERE id=$1", [
        versionId,
      ]),
    ).rejects.toThrow(/immutable/);
    const next = await send("PUT", `/${id}`, {
      ...draft,
      revision: (await published.json()).revision,
      annotations: [],
    });
    expect(next.status).toBe(200);
    expect((await load()).annotations).toEqual([]);
    const entries = await (await fetch(url)).json();
    expect(entries).toContainEqual(
      expect.objectContaining({
        id,
        trigger: "manual",
        versionNo: 2,
        published: false,
        activeVersionNo: null,
      }),
    );
    const body = { name: "New name", revision: (await load()).revision };
    expect(
      (await send("PUT", `/${id}/name`, { ...body, name: " " })).status,
    ).toBe(400);
    expect((await send("PUT", `/${id}/name`, body)).status).toBe(200);
    expect((await send("PUT", `/${id}/name`, body)).status).toBe(409);
    expect(await load()).toMatchObject({ name: "New name", versionNo: 2 });
    expect(
      (
        await db
          .getRepository(WorkflowVersionEntity)
          .findOneByOrFail({ id: versionId })
      ).annotations,
    ).toEqual(updated);
  } finally {
    await app.close();
  }
});
