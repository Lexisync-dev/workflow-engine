import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../../apps/api/src/app.module";

import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("GET /health reports a running API", async () => {
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    await app.listen(0, "127.0.0.1");
    const response = await fetch(`${await app.getUrl()}/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  } finally {
    await app.close();
  }
});

test("workflow lifecycle, validation and missing records", async () => {
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    await app.listen(0, "127.0.0.1");
    const url = `${await app.getUrl()}/workflows`;
    const request = (method: string, path = "", data?: unknown) =>
      fetch(url + path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    expect(await (await request("GET")).json()).toEqual([]);
    for (const invalid of [
      {},
      { name: " " },
      { name: "x", steps: [3] },
      { name: "x", id: "abc" },
    ]) {
      expect((await request("POST", "", invalid)).status).toBe(400);
    }
    const input = {
      name: "Brief",
      description: "Notes",
      steps: ["Summarize", "Translate"],
    };
    const response = await request("POST", "", input);
    expect(response.status).toBe(201);
    const created =
      (await response.json()) as import("@workflow/contracts").Workflow;
    expect(created).toMatchObject(input);
    const path = `/${created.id}`;
    expect(await (await request("GET", path)).json()).toEqual(created);
    expect((await request("PATCH", path, { steps: [""] })).status).toBe(400);
    const updated = await request("PATCH", path, { name: "New" });
    expect(await updated.json()).toMatchObject({
      ...input,
      id: created.id,
      createdAt: created.createdAt,
      name: "New",
    });
    expect(await (await request("GET")).json()).toMatchObject([
      { name: "New" },
    ]);
    expect((await request("DELETE", path)).status).toBe(204);
    for (const method of ["GET", "PATCH", "DELETE"]) {
      expect((await request(method, path)).status).toBe(404);
    }
    expect(await (await request("GET")).json()).toEqual([]);
  } finally {
    await app.close();
  }
});
