import { createRequire } from "node:module";
import path from "node:path";

import { acceptanceEnv } from "../harness/acceptance-env.mjs";
import { orgA, orgB } from "../fixtures/cs01-ids";
import { expect, test } from "./harness";

const require = createRequire(path.resolve("package.json"));
const { Pool } = require("pg");

test("campaign assignment stays inside the active workspace", async ({ page, browser }) => {
  const own = await page.request.post("/api/campaigns", { data: { name: "SEC03 own", organizationId: orgB.id } });
  expect(own.status()).toBe(200);
  const ownCampaign = await own.json();

  const created = await page.request.post("/api/ideas", {
    data: {
      title: "SEC03 idea",
      body: "kept",
      campaignId: ownCampaign.campaign.id,
      organizationId: orgB.id,
    },
  });
  expect(created.status()).toBe(200);
  const idea = await created.json();
  expect(idea.idea.campaignId).toBe(ownCampaign.campaign.id);

  const pool = new Pool({ connectionString: acceptanceEnv().DATABASE_URL });
  const stored = await pool.query("select organization_id from content_idea where id = $1", [idea.idea.id]);
  expect(stored.rows[0].organization_id).toBe(orgA.id);

  const removed = await page.request.patch(`/api/ideas/${idea.idea.id}`, { data: { campaignId: null } });
  expect(removed.status()).toBe(200);
  expect((await removed.json()).idea.campaignId).toBeNull();

  const ownerB = await browser.newContext({ storageState: "tests/.auth/owner-b.json" });
  const foreign = await ownerB.request.post("/api/campaigns", { data: { name: "SEC03 foreign" } });
  expect(foreign.status()).toBe(200);
  const foreignCampaign = await foreign.json();
  await ownerB.close();

  const denied = await page.request.patch(`/api/ideas/${idea.idea.id}`, {
    data: { campaignId: foreignCampaign.campaign.id, title: "should-not-stick" },
  });
  expect(denied.status()).toBe(400);
  const after = await pool.query("select title, campaign_id from content_idea where id = $1", [idea.idea.id]);
  expect(after.rows[0].title).toBe("SEC03 idea");
  expect(after.rows[0].campaign_id).toBeNull();
  await pool.end();
});
