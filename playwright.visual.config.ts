import { defineConfig, devices } from "@playwright/test";

import { acceptanceEnv, APP_PORT } from "./tests/harness/acceptance-env.mjs";

const env = acceptanceEnv();

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/harness/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  outputDir: "test-results/playwright-visual",
  use: {
    baseURL: `http://127.0.0.1:${APP_PORT}`,
    locale: "en-US",
    timezoneId: "Asia/Dhaka",
    deviceScaleFactor: 1,
    animations: "disabled",
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ["--force-device-scale-factor=1"] },
  },
  webServer: {
    command: "node --import ../../tests/harness/acceptance-preload.mjs ./node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3011",
    cwd: "apps/web",
    url: `http://127.0.0.1:${APP_PORT}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    env,
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "visual-desktop",
      dependencies: ["setup"],
      testMatch: /visual-app|visual-states|visual-a11y/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
        storageState: "tests/.auth/owner-a.json",
      },
    },
    {
      name: "visual-mobile",
      dependencies: ["setup"],
      testMatch: /visual-app|visual-a11y/,
      use: {
        ...devices["Pixel 5"],
        deviceScaleFactor: 1,
        storageState: "tests/.auth/owner-a.json",
      },
    },
    {
      name: "visual-desktop-public",
      testMatch: /visual-public/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
      },
    },
    {
      name: "visual-mobile-public",
      testMatch: /visual-public/,
      use: { ...devices["Pixel 5"], deviceScaleFactor: 1 },
    },
  ],
});
