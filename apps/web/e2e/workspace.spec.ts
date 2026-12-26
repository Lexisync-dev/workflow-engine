import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  if (!process.env.WORKFLOW_E2E)
    throw Error("Use the isolated workspace test script.");
  await page.goto("/templates");
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("heading", { name: "Project cost" }),
  ).toBeVisible();
});
test("step on a worker and compare two runs", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Use template").first().click();
  await button("Navigate canvas").click();
  const find = page.getByRole("searchbox", { name: "Find node" });
  await find.fill("Copy hours");
  await page.getByRole("button", { name: /Copy hours ·/ }).click();
  await button("Publish workflow").click();
  await button("Publish version 1").click();
  await expect(button("Run workflow")).toBeEnabled();
  await button("Open workflows").click();
  await page.getByText("Run with breakpoints", { exact: true }).click();
  await page.getByRole("checkbox", { name: /Copy hours/ }).check();
  await button("Run with 1 selected").click();
  await expect(
    page.getByText("Paused before cost", { exact: true }),
  ).toBeVisible();
  await button("Step over").click();
  await expect(
    page.getByText("Paused before rate", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Watch at").fill("{{ $json.cost }}");
  await expect(page.getByText("16", { exact: true }).first()).toBeVisible();
  await button("Add watch").click();
  await expect(page.getByLabel("Watch at")).toHaveCount(2);
  await button("Continue").click();
  await expect(button("Run workflow")).toBeEnabled();
  await button("Run workflow").click();
  await expect(page.getByText(/"cost": 1200/).first()).toBeVisible();
  const search = page.getByRole("searchbox", {
    name: "Search workflow output",
  });
  await search.fill("cost");
  await expect(
    page.getByRole("region", { name: "Matching fields" }).first(),
  ).toContainText("1200");
  await page.goto("/dependencies");
  await expect(
    page.getByRole("button", { name: "Project cost" }).first(),
  ).toBeVisible();
  await page.goto("/notifications");
  await page.getByRole("button", { name: "Mark loaded as read" }).click();
  await page.reload();
  await expect(page.getByText("Unread (0)", { exact: true })).toBeVisible();
  await page.goto("/executions");
  await button("Compare").first().click();
  await button("Compare").last().click();
  await expect(page.getByText(/0 path differences/)).toBeVisible();
});
test("commands, responsive settings and persistent preferences", async ({
  page,
}) => {
  await page.keyboard.press("Control+k");
  const input = page.getByPlaceholder("Find actions or workflows…");
  await input.fill("Settings");
  await input.press("Enter");
  await page.getByLabel("Command shortcut").selectOption("j");
  await page.reload();
  await expect(page.getByLabel("Command shortcut")).toHaveValue("j");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole("main")).toHaveScreenshot("settings-mobile.png");
  await page.keyboard.press("Control+j");
  await expect(input).toBeVisible();
});

test("a named fixture can be pinned and cleared in the expanded editor", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Use template" }).first().click();
  await page.getByText("Copy hours", { exact: true }).first().dblclick();
  const editor = page.getByRole("dialog", { name: "Node editor" });
  await editor.getByText(/Test fixtures ·/).click();
  await editor.getByLabel("Fixture name").fill("Weekend estimate");
  await editor
    .getByLabel("Output by port", { exact: false })
    .fill('{"out":{"cost":1234}}');
  await editor.getByRole("button", { name: "Save and pin" }).click();
  await expect(
    editor.getByRole("button", { name: "Unpin output" }),
  ).toBeVisible();
  await expect(editor.getByText("1234", { exact: true })).toBeVisible();
  await editor.getByRole("button", { name: "Clear all pins" }).click();
  await expect(
    editor.getByRole("button", { name: "Unpin output" }),
  ).toHaveCount(0);
  await expect(
    editor.getByRole("button", { name: "Weekend estimate" }),
  ).toBeVisible();
});

test("lazy expression editor maps sample fields and commits only on Apply", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Use template" }).first().click();
  await page.getByText("Copy hours", { exact: true }).first().dblclick();
  const node = page.getByRole("dialog", { name: "Node editor" });
  const open = node.getByRole("button", { name: "Expand editor" });
  await open.click();
  const studio = page.getByRole("dialog", { name: "Edit expression" });
  const preview = studio.locator("pre[aria-live]");
  await expect(preview).toHaveText("16");
  const code = studio.locator(".cm-content");
  await code.click();
  await page.keyboard.press("Control+a");
  await studio
    .getByRole("button", { name: "Insert $json.hourlyRate", exact: true })
    .click();
  await expect(preview).toHaveText("75");
  await page.keyboard.press("Escape");
  await expect(node.locator("#setting-value")).toHaveValue("{{ $json.hours }}");
  await open.click();
  await code.click();
  await page.keyboard.press("Control+a");
  await studio
    .getByRole("button", { name: "Insert $json.hourlyRate", exact: true })
    .click();
  await studio.getByRole("button", { name: "Apply expression" }).click();
  await expect(node.locator("#setting-value")).toHaveValue(
    "{{ $json.hourlyRate }}",
  );
});
