import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { expect, test } from "./harness";

const root = path.resolve("test-results/cs01e/states");

async function shot(page: import("@playwright/test").Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await mkdir(root, { recursive: true });
  await writeFile(path.join(root, `${name}.png`), await page.screenshot());
}

test("ideas interactive states", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Ideas" }).click();
  await expect(page).toHaveURL(/\/dashboard\/ideas/);
  await expect(page.getByText("CS01 idea A")).toBeVisible();
  await shot(page, "ideas-populated");
  await page.getByRole("tab", { name: /Archived/ }).click();
  await expect(page.getByText("No ideas yet")).toBeVisible();
  await shot(page, "ideas-empty");
  await page.getByRole("tab", { name: /Brainstorm/ }).click();
  await page.getByRole("button", { name: "New idea" }).first().click();
  await expect(page.getByLabel("Title")).toBeVisible();
  await shot(page, "ideas-create");
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.locator("li").filter({ hasText: "CS01 idea A" }).getByRole("button", { name: "Edit" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("CS01 idea A");
  await shot(page, "ideas-edit");
  await page.getByRole("button", { name: "Eid Mubarak" }).click();
  await shot(page, "ideas-gallery");
  const form = page.locator("form").filter({ has: page.getByLabel("AI topic") }).last();
  await form.getByLabel("AI topic").fill("CS01-MODE:brainstorm");
  await page.getByRole("button", { name: "Suggest 3 ideas" }).click();
  await expect(page.getByText("CS01 brainstorm one")).toBeVisible();
  await shot(page, "ideas-ai");
});

test("composer interactive states", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Create post" }).click();
  await expect(page).toHaveURL(/\/dashboard\/composer$/);
  await shot(page, "composer-empty");
  await page.getByRole("textbox", { name: /Caption/ }).fill("CS01 visual caption");
  await shot(page, "composer-caption");
  await page.getByRole("button", { name: "Eid Mubarak" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Eid Mubarak" }).click();
  await shot(page, "composer-template");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  await page.locator("input[type=file]").setInputFiles({ name: "one.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("img", { name: "Upload preview" })).toBeVisible();
  await shot(page, "composer-image");
  await page.getByRole("textbox", { name: /Caption/ }).fill("CS01-MODE:caption");
  await page.getByRole("button", { name: "Generate caption" }).click();
  await expect(page.getByRole("textbox", { name: /Caption/ })).toHaveValue("CS01 caption fixture");
  await shot(page, "composer-ai");
  await page.goto("/dashboard/composer?postId=cs01-post-a");
  await expect(page.getByRole("textbox", { name: /Caption/ })).toHaveValue("CS01 draft A");
  await shot(page, "composer-draft");
  await page.getByLabel("Schedule (optional)").fill("2030-01-15T10:00");
  await shot(page, "composer-schedule");
  await page.goto("/dashboard/composer?ideaId=cs01-idea-a");
  await expect(page.getByText("Creating a post from idea: CS01 idea A")).toBeVisible();
  await shot(page, "composer-handoff");
  await page.goto("/dashboard/composer");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText("Add a caption or an image.");
  await shot(page, "composer-validation");
});

test("records geometry for representative controls", async ({ page }) => {
  await page.goto("/dashboard/composer");
  await expect(page.getByText("New post")).toBeVisible();
  const geometry = await page.evaluate(() => {
    const nodes = [
      document.querySelector("textarea"),
      document.querySelector("button"),
      document.querySelector("h1, h2"),
    ].filter(Boolean) as Element[];
    return nodes.map((node) => {
      const style = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      return {
        tag: node.tagName,
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        padding: style.padding,
        margin: style.margin,
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        lineHeight: style.lineHeight,
        color: style.color,
        backgroundColor: style.backgroundColor,
        borderTopWidth: style.borderTopWidth,
        borderTopColor: style.borderTopColor,
        borderRadius: style.borderRadius,
        textAlign: style.textAlign,
        overflow: style.overflow,
      };
    });
  });
  expect(geometry.length).toBeGreaterThan(0);
  expect(geometry[0].width).toBeGreaterThan(0);
  await mkdir(root, { recursive: true });
  await writeFile(path.join(root, "geometry.json"), JSON.stringify(geometry, null, 2));
});
