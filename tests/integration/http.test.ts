import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("scoped tokens and nested DTO validation guard writes", async () => {
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    const read = "r".repeat(32),
      write = "w".repeat(32);
    configureHttp(app, { production: true, read, write });
    await app.listen(0, "127.0.0.1");
    const path = `${await app.getUrl()}/playground/workflows`;
    const request = (token: string, body?: unknown) =>
      fetch(path, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      });
    const draft = {
      name: "Access",
      nodes: [
        {
          id: "s",
          kind: "manual",
          config: { json: "{}" },
          x: 0,
          y: 0,
          label: "Trigger",
        },
      ],
      edges: [],
    };
    expect((await request("fake")).status).toBe(401);
    expect((await request(read)).status).toBe(200);
    expect((await request(read, draft)).status).toBe(403);
    for (const bad of [
      { ...draft, owner: "other" },
      { ...draft, nodes: [{ ...draft.nodes[0], extra: true }] },
    ])
      expect((await request(write, bad)).status).toBe(400);
    expect((await request(write, draft)).status).toBe(201);
  } finally {
    await app.close();
  }
});
test("local Swagger includes the graph DTO and validation suppresses internal failures", async () => {
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    { bodyParser: false, logger: false, abortOnError: false },
  );
  try {
    configureHttp(app, { production: false });
    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();
    const document = await fetch(`${url}/docs/openapi.json`).then((res) =>
      res.json(),
    );
    expect(
      document.paths["/playground/workflows"].post.requestBody,
    ).toBeDefined();
    expect(document.components.schemas.DraftDto.properties.nodes).toBeDefined();
    const { DataSource } = await import("typeorm");
    await app.get(DataSource).destroy();
    const failed = await fetch(`${url}/playground/workflows`);
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({
      statusCode: 500,
      message: "Internal server error.",
    });
  } finally {
    await app.close();
  }
});
