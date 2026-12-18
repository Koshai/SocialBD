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
  outputDir: "test-results/playwright",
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
    env: {
      ...env,
      CREATIVE_GENERATION_ENABLED: "true",
      CREATIVE_PROVIDER: "gemini",
      CREATIVE_IMAGE_MODEL: "gemini-nano-banana-2.1",
      CREATIVE_IMAGE_PROVIDER_BOUND: "true",
      GEMINI_API_KEY: "cs01-image-stub-key",
      GEMINI_IMAGE_STUB_URL: "http://127.0.0.1:3011/api/img03-live-stub",
    },
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "desktop",
      dependencies: ["setup"],
      testIgnore: /auth\.setup|auth-behavior|public-routes|member-authz|ideas-mobile|composer-mobile|visual-/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
        storageState: "tests/.auth/owner-a.json",
      },
    },
    {
      name: "member",
      dependencies: ["setup"],
      testMatch: /member-authz/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
        storageState: "tests/.auth/member-a.json",
      },
    },
    {
      name: "mobile-ideas",
      dependencies: ["setup"],
      testMatch: /ideas-mobile|composer-mobile/,
      use: {
        ...devices["Pixel 5"],
        deviceScaleFactor: 1,
        storageState: "tests/.auth/owner-a.json",
      },
    },
    {
      name: "auth-behavior",
      dependencies: ["setup"],
      testMatch: /auth-behavior/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
      },
    },
    {
      name: "desktop-public",
      testMatch: /public-routes/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
      },
    },
    {
      name: "mobile",
      testMatch: /public-routes/,
      use: { ...devices["Pixel 5"], deviceScaleFactor: 1 },
    },
  ],
});
