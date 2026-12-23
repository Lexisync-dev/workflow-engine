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
  await button("Continue").click();
  await expect(button("Run workflow")).toBeEnabled();
  await button("Run workflow").click();
  await expect(page.getByText(/"cost": 1200/).first()).toBeVisible();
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
