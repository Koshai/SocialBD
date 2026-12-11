import { defineConfig, devices } from "@playwright/test";

import { agentsAcceptanceEnv, APP_PORT } from "./tests/harness/acceptance-env.mjs";

const env = agentsAcceptanceEnv();

export default defineConfig({
  testDir: "tests/agents-browser",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  outputDir: "test-results/playwright-agents",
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
    { name: "setup", testDir: "tests/e2e", testMatch: /auth\.setup\.ts/ },
    {
      name: "agents",
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
      },
    },
  ],
});
