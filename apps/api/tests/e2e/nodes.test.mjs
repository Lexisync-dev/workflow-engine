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
    const inputs = (kind) => catalog.find((node) => node.type === kind).inputs;
    expect(inputs("manual")).toEqual([]);
    expect(inputs("filter")).toEqual([{ id: "in", label: "Input" }]);
    expect(inputs("merge")[0].multiple).toBe(true);
    expect(inputs("append")[0].multiple).toBe(true);
    expect(inputs("join")).toEqual([
      { id: "left", label: "Left" },
      { id: "right", label: "Right" },
    ]);
  } finally {
    await app.close();
  }
});
