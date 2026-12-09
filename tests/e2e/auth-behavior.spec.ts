import { createRequire } from "node:module";
import path from "node:path";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { expect, test } from "./harness";

import { ownerA } from "../fixtures/cs01-ids";

test.use({ storageState: "tests/.auth/owner-a.json" });

test("sign-out invalidates the session credential", async ({ page, context }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/dashboard/);
  const before = await context.cookies();
  const session = before.find((cookie) => cookie.name.toLowerCase().includes("session"));
  expect(session).toBeTruthy();
  const require = createRequire(path.resolve("packages/db/package.json"));
  const { Client } = require("pg") as typeof import("pg");
  const client = new Client({ connectionString: acceptanceEnv().DATABASE_URL });
  await client.connect();
  const beforeCount = await client.query("select count(*)::int as count from session");

  await page.getByRole("button", { name: ownerA.name }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);

  const replay = await page.request.get("/dashboard", {
    headers: { cookie: `${session?.name}=${session?.value}` },
    maxRedirects: 0,
  });
  expect(replay.status()).toBeGreaterThanOrEqual(300);
  expect(replay.headers().location ?? "").toMatch(/login/);
  const afterCount = await client.query("select count(*)::int as count from session");
  expect(afterCount.rows[0].count).toBeLessThan(beforeCount.rows[0].count);
  await client.end();
});
