import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

test("window large synthetic React Flow graphs and pan to the last node", async ({
  page,
}) => {
  const bundle = execFileSync(
    "bun",
    [
      "build",
      "e2e/benchmark.tsx",
      "--target=browser",
      "--minify",
      "--define",
      'process.env.NODE_ENV="production"',
    ],
    { encoding: "utf8", maxBuffer: 4000000 },
  );
  for (const size of [100, 500, 1000]) {
    await page.goto("about:blank");
    await page.setContent(`<body data-size="${size}"></body>`);
    await page.addStyleTag({
      path: "node_modules/@xyflow/react/dist/style.css",
    });
    await page.addScriptTag({ content: bundle });
    await expect(page.locator("body")).toHaveAttribute("data-pan", /^\d+$/);
    await expect(
      page.getByText(`Transform ${size - 1}`, { exact: true }),
    ).toBeVisible();
    const rendered = await page.locator(".react-flow__node").count();
    expect(rendered).toBeLessThan(50);
    console.log({
      size,
      rendered,
      ...(await page.evaluate(() => ({
        mountMs: document.body.dataset.mount,
        panMs: document.body.dataset.pan,
      }))),
    });
  }
});
