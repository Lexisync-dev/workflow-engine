import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";

import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("GET /health reports a running API", async () => {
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
    const response = await fetch(`${await app.getUrl()}/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  } finally {
    await app.close();
  }
});

test("only graph endpoints accept new workflows", async () => {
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
    const url = await app.getUrl();
    for (const method of ["GET", "POST"])
      expect((await fetch(`${url}/workflows`, { method })).status).toBe(404);
    const request = (body: unknown) =>
      fetch(`${url}/playground/workflows`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    for (const invalid of [
      {},
      { name: " ", nodes: [], edges: [] },
      { name: "x", steps: ["test"] },
    ])
      expect((await request(invalid)).status).toBe(400);
    expect(
      (await request({ name: "Empty graph", nodes: [], edges: [] })).status,
    ).toBe(201);
  } finally {
    await app.close();
  }
});
