import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 90000,
  expect: {
    timeout: 18000,
    toHaveScreenshot: { animations: "disabled", maxDiffPixelRatio: 0.015 },
  },
  use: {
    baseURL: "http://127.0.0.1:26302",
    colorScheme: "light",
    locale: "en-US",
    timezoneId: "UTC",
    viewport: { width: 1440, height: 940 },
    launchOptions: { executablePath: process.env.CHROME_BIN },
  },
  reporter: "line",
});
