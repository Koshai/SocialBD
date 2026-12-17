import path from "node:path";
import { createRequire } from "node:module";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { expect, test } from "./harness";

const require = createRequire(path.resolve("package.json"));
const { Pool } = require("pg");

test("a member saves and reopens an advertising brief", async ({ page }) => {
  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  await pool.query(`delete from creative_brief where organization_id = 'cs01-org-a'`);
  await pool.end();

  await page.goto("/dashboard");
  await expect.poll(async () => {
    const response = await page.request.get("/api/auth/get-session");
    if (!response.ok()) return "";
    const body = (await response.json()) as { session?: { activeOrganizationId?: string | null } };
    return body.session?.activeOrganizationId ?? "";
  }).toBe("cs01-org-a");
  await page.goto("/dashboard/briefs");
  await page.getByLabel("Product or service name").fill("মধু");
  await page.getByLabel("Description").fill("Mustard-flower honey.");
  await page.getByLabel("Price").fill("৳ ১৫০০");
  await page.getByRole("group", { name: "Product image" }).getByRole("button", { name: "Fixture A" }).click();
  await page.getByRole("button", { name: "Save brief" }).click();
  await expect(page.getByRole("status")).toHaveText("Brief saved.");

  await page.reload();
  await page.getByRole("button", { name: "মধু" }).click();
  await expect(page.getByLabel("Product or service name")).toHaveValue("মধু");
  await expect(page.getByLabel("Price")).toHaveValue("৳ ১৫০০");
  await expect(page.getByLabel("Certifications")).toHaveValue("");
  await page.getByLabel("Target audience").fill("Home cooks");
  await page.getByRole("button", { name: "Save brief" }).click();
  await expect(page.getByRole("status")).toHaveText("Brief saved.");

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("heading", { level: 3, name: "Advertising brief" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.resolve("docs/creative-studio/img-02-owner-review/desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Save brief" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.resolve("docs/creative-studio/img-02-owner-review/mobile.png") });
});
