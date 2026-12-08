import path from "node:path";

import { defineConfig, devices } from "@playwright/test";

process.env.OPENAI_API_KEY = "";
process.env.RESEND_API_KEY = "";
process.env.META_APP_SECRET = "";
process.env.LINKEDIN_CLIENT_SECRET = "";

const port = 3011;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/harness/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    locale: "en-US",
    timezoneId: "Asia/Dhaka",
    deviceScaleFactor: 1,
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ["--force-device-scale-factor=1"] },
  },
  webServer: {
    command: "node --import ../../tests/harness/block-outbound.mjs ./node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3011",
    cwd: "apps/web",
    url: `http://127.0.0.1:${port}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...process.env,
      QUEUEORA_CS01: "1",
      OPENAI_API_KEY: "",
      RESEND_API_KEY: "",
      META_APP_SECRET: "",
      LINKEDIN_CLIENT_SECRET: "",
      DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:5436/queueora_cs01",
      REDIS_URL: "redis://127.0.0.1:6381",
      MEDIA_STORAGE_PATH: path.resolve("storage/queueora-cs01-media"),
      BETTER_AUTH_SECRET: "cs01-local-test-secret-not-a-credential",
      BETTER_AUTH_URL: `http://127.0.0.1:${port}`,
    },
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
    },
    {
      name: "mobile",
      testMatch: /public-routes/,
      use: { ...devices["Pixel 5"], deviceScaleFactor: 1 },
    },
  ],
});
