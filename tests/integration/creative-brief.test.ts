import { createRequire } from "node:module";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

const { Pool } = createRequire(path.resolve("packages/db/package.json"))("pg");

const actor = {
  userId: "cs01-user-member-a" as string | null,
  organizationId: "cs01-org-a" as string | null,
};

vi.mock("@/lib/dashboard-session", () => ({
  getDashboardSession: async () =>
    actor.userId
      ? { user: { id: actor.userId }, session: { activeOrganizationId: actor.organizationId } }
      : null,
}));

import { acceptanceEnv, assertAcceptanceEnv } from "../harness/acceptance-env.mjs";
import { getCreativeBrief } from "../../packages/db/src/creative-brief";

const env = acceptanceEnv();
assertAcceptanceEnv(env);

const payload = {
  productName: "মধু",
  description: "Mustard-flower honey.",
  facts: "Collected in Rajshahi.",
  audience: "Home cooks",
  offer: "",
  price: "৳ ১৫০০",
  certifications: "",
  cta: "",
  disclaimer: "",
  language: "bn",
  aspectRatio: "4:5",
  visualStyle: "product",
  productGalleryImageId: "cs01-gallery-a",
  referenceGalleryImageId: null,
};

describe("advertising brief", () => {
  afterEach(async () => {
    const pool = new Pool({ connectionString: env.DATABASE_URL });
    await pool.query(`delete from creative_brief where organization_id in ('cs01-org-a', 'cs01-org-b')`);
    await pool.query(`delete from brand_kit where organization_id = 'cs01-org-a'`);
    await pool.end();
    actor.userId = "cs01-user-member-a";
    actor.organizationId = "cs01-org-a";
  });

  it("stores entered text, leaves blank claims empty, and reopens the brief", async () => {
    const pool = new Pool({ connectionString: env.DATABASE_URL });
    const table = await pool.query(`select to_regclass('creative_brief') as name`);
    await pool.query(
      `insert into brand_kit (organization_id, default_cta, default_disclaimer)
       values ('cs01-org-a', 'Shop now', 'Results vary.')
       on conflict (organization_id) do update set default_cta = excluded.default_cta, default_disclaimer = excluded.default_disclaimer`,
    );
    await pool.end();
    expect(table.rows[0]?.name).toBe("creative_brief");

    const { POST } = await import("../../apps/web/src/app/api/briefs/route");
    const { GET, PUT } = await import("../../apps/web/src/app/api/briefs/[briefId]/route");
    const created = await POST(new Request("http://localhost/api/briefs", { method: "POST", body: JSON.stringify(payload) }));
    expect(created.status).toBe(200);
    const body = await created.json();
    expect(body.brief.productName).toBe("মধু");
    expect(body.brief.price).toBe("৳ ১৫০০");
    expect(body.brief.certifications).toBeNull();
    expect(body.brief.offer).toBeNull();
    expect(body.brief.cta).toBeNull();
    expect(body.brief.effectiveCta).toBe("Shop now");

    const reopened = await GET(new Request("http://localhost"), { params: Promise.resolve({ briefId: body.brief.id }) });
    expect((await reopened.json()).brief.description).toBe("Mustard-flower honey.");

    actor.organizationId = "cs01-org-b";
    actor.userId = "cs01-user-owner-b";
    expect((await GET(new Request("http://localhost"), { params: Promise.resolve({ briefId: body.brief.id }) })).status).toBe(404);

    actor.organizationId = "cs01-org-a";
    actor.userId = "cs01-user-member-a";
    const updated = await PUT(new Request("http://localhost", {
      method: "PUT",
      body: JSON.stringify({ ...payload, audience: "New parents", cta: "এখনই নিন" }),
    }), { params: Promise.resolve({ briefId: body.brief.id }) });
    expect(updated.status).toBe(200);
    const saved = await updated.json();
    expect(saved.brief.audience).toBe("New parents");
    expect(saved.brief.cta).toBe("এখনই নিন");
    expect((await getCreativeBrief("cs01-org-a", body.brief.id))?.price).toBe("৳ ১৫০০");
  });

  it("rejects another organization's gallery image", async () => {
    const { POST } = await import("../../apps/web/src/app/api/briefs/route");
    actor.userId = null;
    expect((await POST(new Request("http://localhost/api/briefs", { method: "POST", body: JSON.stringify(payload) }))).status).toBe(401);
    actor.userId = "cs01-user-owner-a";
    const foreign = await POST(new Request("http://localhost/api/briefs", {
      method: "POST",
      body: JSON.stringify({ ...payload, productGalleryImageId: "cs01-gallery-b" }),
    }));
    expect(foreign.status).toBe(404);
    expect((await getCreativeBrief("cs01-org-a", "missing"))).toBeNull();
  });
});
