import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { NodesModule } from "../../src/modules/nodes/nodes.module";

test("catalog endpoints expose serializable node properties without handlers", async () => {
  const app = await NestFactory.create(NodesModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();
    const catalog = await fetch(`${url}/api/v1/nodes`).then((r) => r.json());
    for (const node of catalog) {
      const response = await fetch(`${url}/api/v1/nodes/${node.type}`);
      expect(await response.json()).toEqual(node);
      expect(node.properties.map((p) => p.key).sort()).toEqual(
        Object.keys(node.defaults).sort(),
      );
      expect(node.execute).toBeUndefined();
    }
    expect(catalog.length).toBeGreaterThan(0);
  } finally {
    await app.close();
  }
});
