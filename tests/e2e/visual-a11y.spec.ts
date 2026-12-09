import { writeFile } from "node:fs/promises";

import AxeBuilder from "@axe-core/playwright";

import { a11yDelta, navFindingTarget, type A11yNode } from "../fixtures/a11y-login";
import { appA11yBaseline } from "../fixtures/a11y-app";
import { orgA } from "../fixtures/cs01-ids";
import { expect, test } from "./harness";

function nodesFrom(results: Awaited<ReturnType<AxeBuilder["analyze"]>>): A11yNode[] {
  return results.violations
    .filter((item) => item.impact === "critical" || item.impact === "serious")
    .flatMap((violation) =>
      violation.nodes.map((node) => ({
        id: violation.id,
        impact: violation.impact,
        target: node.target.join(" "),
        fg: node.any?.[0]?.data?.fgColor ?? null,
        bg: node.any?.[0]?.data?.bgColor ?? null,
        ratio: node.any?.[0]?.data?.contrastRatio ?? null,
      })),
    );
}

for (const item of [
  { id: "ideas", path: "/dashboard/ideas", heading: "Content ideas" },
  { id: "composer", path: "/dashboard/composer", heading: "New post" },
] as const) {
  test(`${item.id} accessibility matches the recorded baseline`, async ({ page }, testInfo) => {
    await page.goto("/dashboard");
    await expect(page.getByRole("combobox").first()).toHaveValue(orgA.id);
    await page.goto(item.path);
    if (!page.url().endsWith(item.path)) {
      await page.evaluate((href) => {
        const link = document.querySelector(`a[href="${href}"]`);
        if (link instanceof HTMLAnchorElement) link.click();
      }, item.path);
    }
    await expect(page).toHaveURL(new RegExp(`${item.path}$`));
    await expect(page.getByRole("heading", { name: item.heading })).toBeVisible();
    if (item.id === "ideas") {
      await expect(page.locator('nav[aria-label="Dashboard"] a[href="/dashboard/ideas"]')).toHaveAttribute("aria-current", "page");
    }
    const results = await new AxeBuilder({ page }).analyze();
    const raw = nodesFrom(results);
    const evidence = await page.evaluate((selectors) => {
      return selectors.map((selector) => {
        const element = document.querySelector(selector);
        const anchor = element?.closest("a[href]");
        const nav = anchor?.closest("nav[aria-label]");
        if (!element || !anchor || !nav) return null;
        let child: Element = element;
        while (child.parentElement && child.parentElement !== anchor) child = child.parentElement;
        const childIndex = [...anchor.children].indexOf(child);
        if (childIndex < 0) return null;
        return {
          navLabel: nav.getAttribute("aria-label") ?? "",
          href: anchor.getAttribute("href") ?? "",
          childIndex,
        };
      });
    }, raw.map((node) => node.target));
    const actual = raw.map((node, index) => ({
      ...node,
      target: navFindingTarget(evidence[index], node.target),
    }));
    const key = `${testInfo.project.name}-${item.id}`;
    if (process.env.CS01_RECORD_A11Y === "1") {
      await writeFile(`test-results/a11y-${key}.json`, JSON.stringify(actual, null, 2));
    }
    const expected = appA11yBaseline[key];
    expect(expected, `${key} ${JSON.stringify(actual)}`).toBeTruthy();
    const delta = a11yDelta(actual, expected);
    expect(delta).toEqual({ added: [], resolved: [], worsened: [] });
  });
}

test("caption accepts keyboard input and template replacement confirms", async ({ page }) => {
  await page.context().addCookies([
    { name: "socialbd-locale", value: "en", url: "http://127.0.0.1:3011" },
    { name: "socialbd-theme", value: "light", url: "http://127.0.0.1:3011" },
  ]);
  await page.goto("/dashboard");
  await expect(page.getByRole("combobox").first()).toHaveValue(orgA.id);
  await page.goto("/dashboard/composer");
  const caption = page.getByRole("textbox", { name: /Caption/ });
  await caption.focus();
  await expect(caption).toBeFocused();
  await page.keyboard.type("CS01 keyboard");
  await expect(caption).toHaveValue("CS01 keyboard");
  const template = page.getByRole("button", { name: "Eid Mubarak" });
  await template.scrollIntoViewIfNeeded();
  let message = "";
  page.once("dialog", (dialog) => {
    message = dialog.message();
    dialog.dismiss();
  });
  await template.click();
  expect(message.length).toBeGreaterThan(0);
  await expect(caption).toHaveValue("CS01 keyboard");
});
