import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";

import { expect, test } from "./harness";

const root = path.resolve("test-results/cs01e");

async function capture(page: import("@playwright/test").Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  const options = { animations: "disabled" as const, caret: "hide" as const };
  const first = await page.screenshot(options);
  const second = await page.screenshot(options);
  const left = PNG.sync.read(first);
  const right = PNG.sync.read(second);
  const diff = new PNG({ width: left.width, height: left.height });
  const changed = pixelmatch(left.data, right.data, diff.data, left.width, left.height, { threshold: 0 });
  expect(changed, name).toBe(0);
  const file = path.join(root, `${name}.png`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, first);
}

for (const locale of ["en", "bn"] as const) {
  for (const theme of ["light", "dark"] as const) {
    test(`login ${locale} ${theme}`, async ({ page, context }, testInfo) => {
      await context.addCookies([
        { name: "socialbd-locale", value: locale, url: "http://127.0.0.1:3011" },
        { name: "socialbd-theme", value: theme, url: "http://127.0.0.1:3011" },
      ]);
      await page.goto("/login");
      await expect(page).toHaveURL(/\/login/);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.getByRole("button", { name: locale === "bn" ? "সাইন ইন" : "Sign in" })).toBeVisible();
      const viewport = testInfo.project.name === "mobile" ? "mobile" : "desktop";
      await capture(page, `${viewport}/login-${locale}-${theme}`);
    });
  }
}
