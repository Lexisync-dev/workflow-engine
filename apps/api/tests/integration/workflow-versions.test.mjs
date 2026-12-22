import { expect, test } from "bun:test";
import { WorkflowsService } from "../../src/modules/workflows/workflows.service";

function fixture(changes = {}) {
  const manager = {
    findOne: async (_, options) => {
      expect(options.where).toMatchObject({ id: "w", isPlayground: true });
      return { id: "w", revision: 4, name: "Test" };
    },
    findOneOrFail: async () => ({ id: "draft", versionNo: 3 }),
    ...changes,
  };
  return new WorkflowsService({ transaction: (_, read) => read(manager) });
}

test("version history keeps current revision and orders metadata newest first", async () => {
  const api = fixture({
    find: async (_, options) => {
      expect(options.where).toEqual({ workflowId: "w" });
      expect(options.order).toEqual({ versionNo: "DESC" });
      return [{ id: "draft", versionNo: 3, createdAt: new Date(0) }];
    },
  });
  const result = await api.history("w");
  expect(result.current.revision).toBe(4);
  expect(result.versions[0].publishedAt).toBeNull();
});
test("versions cannot be read across workflows or outside the workspace", async () => {
  await expect(
    fixture({
      findOneBy: async (_, where) => {
        expect(where).toEqual({ workflowId: "w", id: "other" });
        return null;
      },
    }).snapshot("w", "other"),
  ).rejects.toThrow("Version not found");
  await expect(
    fixture({ findOne: async () => null }).history("w"),
  ).rejects.toThrow("Workflow not found");
});
test("snapshot reads graph and annotations from the requested version", async () => {
  const api = fixture({
    findOneBy: async () => ({
      id: "old",
      versionNo: 1,
      publishedAt: new Date(),
      annotations: [],
    }),
    find: async (_, options) => {
      expect(options.where.versionId).toBe("old");
      return [];
    },
  });
  expect(await api.snapshot("w", "old")).toMatchObject({
    versionNo: 1,
    revision: 4,
    published: true,
    nodes: [],
    annotations: [],
  });
});
