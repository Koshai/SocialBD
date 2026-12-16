import path from "node:path";
import { createRequire } from "node:module";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { expect, test } from "./harness";

const require = createRequire(path.resolve("package.json"));
const { Pool } = require("pg");

test("an owner saves, reloads, and edits the brand kit from the keyboard", async ({ page }) => {
  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  await pool.query(`delete from brand_kit where organization_id = 'cs01-org-a'`);
  await pool.end();

  await page.goto("/dashboard");
  await expect.poll(async () => {
    const response = await page.request.get("/api/auth/get-session");
    if (!response.ok()) return "";
    const body = (await response.json()) as { session?: { activeOrganizationId?: string | null } };
    return body.session?.activeOrganizationId ?? "";
  }).toBe("cs01-org-a");
  await page.goto("/dashboard/settings");
  await expect(page.getByRole("heading", { name: "Brand Kit" })).toBeVisible();
  await page.getByRole("button", { name: "Fixture A" }).click();
  await page.getByLabel("Primary color", { exact: true }).fill("#112233");
  await page.getByLabel("Default CTA").fill("এখনই অর্ডার করুন");
  await page.getByLabel("Disclaimer").fill("Delivery is extra.");
  await page.getByLabel("Prohibited phrase 1").fill("guaranteed");
  await page.getByRole("button", { name: "Add phrase" }).click();
  await page.getByLabel("Prohibited phrase 2").fill("গ্যারান্টি");

  await page.getByRole("button", { name: "Fixture A" }).focus();
  await page.getByRole("button", { name: "Save brand kit" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Brand kit saved.");

  await page.reload();
  await expect(page.getByLabel("Default CTA")).toHaveValue("এখনই অর্ডার করুন");
  await expect(page.getByLabel("Primary color", { exact: true })).toHaveValue("#112233");
  await expect(page.getByLabel("Prohibited phrase 2")).toHaveValue("গ্যারান্টি");

  await page.getByLabel("Disclaimer").fill("Updated disclaimer.");
  await page.getByRole("button", { name: "Remove phrase" }).first().click();
  await page.getByRole("button", { name: "Save brand kit" }).click();
  await expect(page.getByRole("status")).toHaveText("Brand kit saved.");
  await expect(page.getByLabel("Disclaimer")).toHaveValue("Updated disclaimer.");
  await expect(page.getByLabel("Prohibited phrase 1")).toHaveValue("গ্যারান্টি");

  await page.getByLabel("Primary color", { exact: true }).fill("teal");
  await page.getByRole("button", { name: "Save brand kit" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "#RRGGBB" })).toBeVisible();

  const kit = page.getByRole("heading", { name: "Brand Kit" }).locator("xpath=..");
  await kit.screenshot({
    path: path.resolve("docs/creative-studio/img-01-owner-review/desktop.png"),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await kit.screenshot({
    path: path.resolve("docs/creative-studio/img-01-owner-review/mobile.png"),
  });
});

test("a member can read the brand kit and cannot save it", async ({ browser }) => {
  const member = await browser.newContext({ storageState: "tests/.auth/member-a.json" });
  const page = await member.newPage();
  await page.goto("/dashboard");
  await expect.poll(async () => {
    const response = await page.request.get("/api/auth/get-session");
    if (!response.ok()) return "";
    const body = (await response.json()) as { session?: { activeOrganizationId?: string | null } };
    return body.session?.activeOrganizationId ?? "";
  }).toBe("cs01-org-a");
  await page.goto("/dashboard/settings");
  await expect(page.getByText("You can view this brand kit.")).toBeVisible();
  await expect(page.getByLabel("Default CTA")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Save brand kit" })).toHaveCount(0);
  await member.close();
});
