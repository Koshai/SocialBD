import { defineConfig, devices } from "@playwright/test";

import { acceptanceEnv, APP_PORT } from "./tests/harness/acceptance-env.mjs";

const env = acceptanceEnv();

export default defineConfig({
  testDir: "tests/defects",
  globalSetup: "./tests/harness/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  outputDir: "test-results/playwright-defects",
  use: {
    baseURL: `http://127.0.0.1:${APP_PORT}`,
    locale: "en-US",
    timezoneId: "Asia/Dhaka",
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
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
    { name: "setup", testMatch: /auth\.setup\.ts/, testDir: "tests/e2e" },
    {
      name: "defects",
      dependencies: ["setup"],
      testMatch: /r22-owner|r23/,
      use: { ...devices["Desktop Chrome"], storageState: "tests/.auth/owner-a.json" },
    },
    {
      name: "defects-member",
      dependencies: ["setup"],
      testMatch: /r22-member/,
      use: { ...devices["Desktop Chrome"], storageState: "tests/.auth/member-a.json" },
    },
  ],
});
