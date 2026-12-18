import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { expect, test } from "./harness";

const require = createRequire(path.resolve("package.json"));
const { Pool } = require("pg");
const sharp = require("sharp");

const liveEnv = {
  ...acceptanceEnv(),
  CREATIVE_GENERATION_ENABLED: "true",
  CREATIVE_PROVIDER: "gemini",
  CREATIVE_IMAGE_MODEL: "gemini-nano-banana-2.1",
  CREATIVE_IMAGE_PROVIDER_BOUND: "true",
  GEMINI_API_KEY: "cs01-image-stub-key",
  GEMINI_IMAGE_STUB_URL: "http://127.0.0.1:3011/api/img03-live-stub",
};

test("an owner generates a scene through the worker stub and reopens it", async ({ page }) => {
  const png = await sharp({
    create: { width: 32, height: 32, channels: 3, background: { r: 20, g: 80, b: 40 } },
  }).png().toBuffer();
  const media = path.resolve(acceptanceEnv().MEDIA_STORAGE_PATH, "cs01-org-a");
  await mkdir(media, { recursive: true });
  await writeFile(path.join(media, "cs01-fixture.png"), png);

  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  await pool.query(`delete from creative_brief where organization_id = 'cs01-org-a'`);
  await pool.query(
    `insert into creative_entitlement (organization_id, daily_job_limit, daily_micro_unit_limit, currency)
     values ('cs01-org-a', 5, 1000000, 'USD')
     on conflict (organization_id) do update
     set daily_job_limit = 5, daily_micro_unit_limit = 1000000, currency = 'USD'`,
  );
  await pool.end();

  const worker: ChildProcess = spawn(
    process.execPath,
    ["--import", "./tests/harness/acceptance-preload.mjs", "./apps/worker/node_modules/tsx/dist/cli.mjs", "apps/worker/src/index.ts"],
    { env: liveEnv, stdio: ["ignore", "pipe", "pipe"] },
  );
  let logs = "";
  worker.stdout?.on("data", (chunk) => { logs += chunk.toString(); });
  worker.stderr?.on("data", (chunk) => { logs += chunk.toString(); });
  try {
    await expect.poll(() => logs).toContain("creative-image");
    await page.goto("/dashboard");
    await expect.poll(async () => {
      const response = await page.request.get("/api/auth/get-session");
      if (!response.ok()) return "";
      const body = await response.json() as { session?: { activeOrganizationId?: string | null } };
      return body.session?.activeOrganizationId ?? "";
    }).toBe("cs01-org-a");
    await page.goto("/dashboard/briefs");
    await page.getByLabel("Product or service name").fill("মধু");
    await page.getByLabel("Description").fill("Mustard-flower honey.");
    await page.getByRole("group", { name: "Product image" }).getByRole("button", { name: "Fixture A" }).click();
    await page.getByRole("button", { name: "Save brief" }).click();
    await expect(page.getByText("Brief saved.")).toBeVisible();
    await page.getByRole("button", { name: "Generate image" }).click();
    await expect(page.getByText("$0.03552")).toBeVisible();
    await page.getByRole("button", { name: "Confirm generation" }).click();
    await expect(page.getByRole("img", { name: "Generated scene" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("$0.035745")).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "মধু" }).click();
    await expect(page.getByRole("img", { name: "Generated scene" })).toBeVisible();
    expect(logs).not.toContain("generativelanguage.googleapis.com");
  } finally {
    worker.kill();
  }
});
