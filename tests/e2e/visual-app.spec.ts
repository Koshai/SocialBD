import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { PNG } from "pngjs";

import { orgA } from "../fixtures/cs01-ids";
import { exactCompare } from "../visual/compare";
import { expect, test } from "./harness";

const root = path.resolve(process.env.CS01_VISUAL_ROOT ?? "test-results/cs01f");

async function capture(page: import("@playwright/test").Page, name: string) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map(async (image) => {
        if (image.complete) return;
        await image.decode().catch(() => undefined);
      }),
    );
  });
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const style = document.createElement("style");
    style.textContent = "*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }";
    document.head.appendChild(style);
  });
  const options = { animations: "disabled" as const, caret: "hide" as const };
  const first = await page.screenshot(options);
  const second = await page.screenshot(options);
  const left = PNG.sync.read(first);
  const right = PNG.sync.read(second);
  expect(left.width).toBe(right.width);
  expect(left.height).toBe(right.height);
  const report = exactCompare(left, right);
  const changed = report.differentPixels;
  const file = path.join(root, `${name}.png`);
  await mkdir(path.dirname(file), { recursive: true });
  expect(changed, name).toBe(0);
  await writeFile(file, first);
  return { width: left.width, height: left.height };
}

async function apply(page: import("@playwright/test").Page, context: import("@playwright/test").BrowserContext, locale: "en" | "bn", theme: "light" | "dark") {
  await context.addCookies([
    { name: "socialbd-locale", value: locale, url: "http://127.0.0.1:3011" },
    { name: "socialbd-theme", value: theme, url: "http://127.0.0.1:3011" },
  ]);
  await page.goto("/dashboard");
  await expect(page.getByRole("combobox").first()).toHaveValue(orgA.id);
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

const pages = [
  { id: "dashboard", path: "/dashboard", landmark: { en: "Home", bn: "হোম" } },
  { id: "ideas", path: "/dashboard/ideas", landmark: { en: "Content ideas", bn: "কনটেন্ট আইডিয়া" } },
  { id: "composer", path: "/dashboard/composer", landmark: { en: "New post", bn: "নতুন পোস্ট" } },
] as const;

for (const locale of ["en", "bn"] as const) {
  for (const theme of ["light", "dark"] as const) {
    for (const item of pages) {
      test(`${item.id} ${locale} ${theme}`, async ({ page, context }, testInfo) => {
        await apply(page, context, locale, theme);
        await page.goto(item.path);
        if (!page.url().endsWith(item.path)) {
          await page.evaluate((href) => {
            const link = document.querySelector(`a[href="${href}"]`);
            if (link instanceof HTMLAnchorElement) link.click();
          }, item.path);
        }
        await expect(page).toHaveURL(new RegExp(`${item.path}$`));
        await expect(page.getByRole("heading", { name: item.landmark[locale] })).toBeVisible();
        await expect(page.getByRole("combobox").first()).toHaveValue(orgA.id);
        const viewport = testInfo.project.use.viewport?.width === 1280 ? "desktop" : "mobile";
        const shot = await capture(page, `${viewport}/${item.id}-${locale}-${theme}`);
        if (item.id === "composer" && locale === "en" && theme === "light" && viewport === "desktop") {
          const version = await page.evaluate(() => navigator.userAgent);
          await writeFile(
            path.join(root, "environment.json"),
            JSON.stringify(
              {
                userAgent: version,
                viewport: testInfo.project.use.viewport,
                deviceScaleFactor: testInfo.project.use.deviceScaleFactor,
                locale: "en-US",
                timezone: "Asia/Dhaka",
                screenshot: shot,
              },
              null,
              2,
            ),
          );
        }
      });
    }
  }
}
