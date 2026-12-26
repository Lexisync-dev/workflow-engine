import { expect, test } from "bun:test";
import { QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { workflowKeys } from "../features/workflow-builder/query-keys";
import { apiMessage, createQueryClient } from "../lib/api/query";
import { useApiMutation, useApiQuery } from "../lib/api/useApi";

function Consumer({ read, write, capture }) {
  const query = useApiQuery(workflowKeys.list, read, { enabled: false });
  const mutation = useApiMutation(write, [workflowKeys.list]);
  capture({ query, mutation });
  return null;
}

function hooks(read, write) {
  const client = createQueryClient();
  let result;
  renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(Consumer, {
        read,
        write,
        capture: (value) => {
          result = value;
        },
      }),
    ),
  );
  return { client, ...result };
}

test("the generic hooks cache reads and invalidate them after a successful write", async () => {
  let calls = 0;
  const { client, query, mutation } = hooks(
    async () => {
      calls++;
      return [{ id: "workflow" }];
    },
    async (id, revision) => ({ id, revision }),
  );
  expect(calls).toBe(0);
  await Promise.all([query.refetch(), query.refetch()]);
  expect(calls).toBe(1);
  expect(client.getQueryData(workflowKeys.list)).toEqual([{ id: "workflow" }]);
  expect(createQueryClient().getQueryData(workflowKeys.list)).toBeUndefined();
  expect(await mutation.mutateAsync(["workflow", 2])).toEqual({
    id: "workflow",
    revision: 2,
  });
  expect(client.getQueryState(workflowKeys.list).isInvalidated).toBe(true);
  client.clear();
});

test("API failures reach query and mutation error states without replaying writes", async () => {
  let writes = 0;
  const { query, mutation, client } = hooks(
    async () => ({ error: "No access" }),
    async () => {
      writes++;
      return { error: "Conflict" };
    },
  );
  const result = await query.refetch();
  expect(result.isError).toBe(true);
  expect(apiMessage(result.error, "fallback")).toBe("No access");
  expect(apiMessage(new Error("internal"), "fallback")).toBe("fallback");
  client.setQueryData(workflowKeys.list, []);
  await expect(mutation.mutateAsync([])).rejects.toThrow("Conflict");
  expect(writes).toBe(1);
  expect(client.getQueryState(workflowKeys.list).isInvalidated).toBe(false);
  client.clear();
});
