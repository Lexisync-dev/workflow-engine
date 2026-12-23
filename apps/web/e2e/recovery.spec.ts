import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";

test.beforeEach(() => {
  if (!process.env.WORKFLOW_E2E)
    throw Error("Use the isolated workspace test script.");
});
test("two tabs preserve conflicting server autosaves as separate drafts", async ({
  page,
  context,
}) => {
  await page.goto("/templates");
  await page.getByRole("button", { name: "Use template" }).first().click();
  const name = page.getByLabel("Workflow name");
  await expect(name).toHaveValue("Project cost");
  const second = await context.newPage();
  await second.goto(page.url());
  for (const tab of [page, second]) {
    await tab.getByRole("button", { name: "Open workflows" }).click();
    await tab.getByText("Autosave edits to server").click();
  }
  await name.fill("First writer");
  await expect(page.getByText("Pending autosave")).toBeVisible();
  await expect(page.getByText(/v1 · Draft/)).toBeVisible();
  await second.getByLabel("Workflow name").fill("Second writer");
  await expect(
    second.getByText("Autosave paused", { exact: true }),
  ).toBeVisible();
  await second.getByRole("button", { name: "Open workflows" }).click();
  await second.getByRole("menuitem", { name: "Save as new draft" }).click();
  await expect(second).not.toHaveURL(page.url());
  await page.reload();
  await expect(name).toHaveValue("First writer");
  await second.reload();
  await expect(second.getByLabel("Workflow name")).toHaveValue("Second writer");
});
test("webhook import requires an active replacement credential", async ({
  page,
  request,
}) => {
  const api = "http://127.0.0.1:26301/playground";
  const created = await request.post(`${api}/credentials`, {
    data: {
      name: "Test sender",
      kind: "webhook",
      secret: randomBytes(32).toString("hex"),
    },
  });
  expect(created.ok()).toBeTruthy();
  const { id } = await created.json();
  await page.goto("/");
  await page.getByText("Import JSON").click();
  const file = {
    format: "workflow/v1",
    draft: {
      name: "Incoming event",
      nodes: [
        {
          kind: "webhook",
          id: "inbound",
          label: "Receive",
          config: { method: "POST", credentialId: "@choose" },
          x: 0,
          y: 0,
        },
      ],
      edges: [],
    },
  };
  await page.getByLabel("Workflow file").setInputFiles({
    name: "example.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(file)),
  });
  const create = page.getByRole("button", { name: "Create draft" });
  await expect(create).toBeDisabled();
  await page.getByLabel(/Receive · POST/).selectOption(id);
  await create.click();
  await expect(page.getByLabel("Workflow name")).toHaveValue("Incoming event");
  const workflow = new URL(page.url()).searchParams.get("workflow");
  const draft = await (
    await request.get(`${api}/workflows/${workflow}`)
  ).json();
  expect(draft.nodes[0].config.credentialId).toBe(id);
  expect(draft.published).toBe(false);
});
