import { createRequire } from "node:module";
import path from "node:path";
import { randomUUID } from "node:crypto";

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
import { getBrandKit } from "../../packages/db/src/brand-kit";

const env = acceptanceEnv();
assertAcceptanceEnv(env);

describe("brand kit", () => {
  afterEach(async () => {
    const pool = new Pool({ connectionString: env.DATABASE_URL });
    await pool.query(`delete from brand_kit where organization_id in ('cs01-org-a', 'cs01-org-b')`);
    await pool.query(
      `delete from workspace_gallery_image where id like 'brand-kit-%'`,
    );
    await pool.query(
      `update member set role = 'member' where id = 'cs01-member-member-a'`,
    );
    await pool.end();
    actor.userId = "cs01-user-member-a";
    actor.organizationId = "cs01-org-a";
  });

  it("stores English and Bangla kit fields for one organization", async () => {
    const pool = new Pool({ connectionString: env.DATABASE_URL });
    const table = await pool.query(`select to_regclass('brand_kit') as name`);
    await pool.end();
    expect(table.rows[0]?.name).toBe("brand_kit");

    const { PUT, GET } = await import("../../apps/web/src/app/api/brand-kit/route");
    actor.userId = "cs01-user-owner-a";
    const saved = await PUT(new Request("http://localhost/api/brand-kit", {
      method: "PUT",
      body: JSON.stringify({
        logoGalleryImageId: "cs01-gallery-a",
        primaryColor: "#0D9488",
        secondaryColor: "#112233",
        accentColor: "#abcdef",
        defaultCta: "এখনই অর্ডার করুন",
        defaultDisclaimer: "Price excludes delivery.",
        prohibitedPhrases: ["guaranteed", "গ্যারান্টি", "guaranteed"],
      }),
    }));
    expect(saved.status).toBe(200);
    const body = await saved.json();
    expect(body.defaultCta).toBe("এখনই অর্ডার করুন");
    expect(body.primaryColor).toBe("#0d9488");
    expect(body.prohibitedPhrases).toEqual(["guaranteed", "গ্যারান্টি"]);
    actor.userId = "cs01-user-member-a";
    const read = await GET();
    expect(read.status).toBe(200);
    expect((await read.json()).logoGalleryImageId).toBe("cs01-gallery-a");
    actor.organizationId = "cs01-org-b";
    actor.userId = "cs01-user-owner-b";
    expect((await (await GET()).json()).logoGalleryImageId).toBeNull();
    expect((await getBrandKit("cs01-org-b")).defaultCta).toBeNull();
  });

  it("returns 404 for another organization's logo and rejects invalid kit data", async () => {
    const pool = new Pool({ connectionString: env.DATABASE_URL });
    await pool.query(
      `insert into workspace_gallery_image (
         id, organization_id, uploaded_by_user_id, name, category, media_path, media_mime_type, created_at
       ) values ('brand-kit-bad-mime', 'cs01-org-a', 'cs01-user-owner-a', 'Bad', 'product', 'cs01-org-a/bad.svg', 'image/svg+xml', now())`,
    );
    await pool.end();
    const { PUT } = await import("../../apps/web/src/app/api/brand-kit/route");
    actor.userId = "cs01-user-owner-a";
    const foreign = await PUT(new Request("http://localhost/api/brand-kit", {
      method: "PUT",
      body: JSON.stringify({ logoGalleryImageId: "cs01-gallery-b" }),
    }));
    expect(foreign.status).toBe(404);
    const mime = await PUT(new Request("http://localhost/api/brand-kit", {
      method: "PUT",
      body: JSON.stringify({ logoGalleryImageId: "brand-kit-bad-mime" }),
    }));
    expect(mime.status).toBe(400);
    const color = await PUT(new Request("http://localhost/api/brand-kit", {
      method: "PUT",
      body: JSON.stringify({ primaryColor: "teal" }),
    }));
    expect(color.status).toBe(400);
    expect((await getBrandKit("cs01-org-a")).logoGalleryImageId).toBeNull();
  });

  it("lets owners and admins update and refuses a member", async () => {
    const { PUT } = await import("../../apps/web/src/app/api/brand-kit/route");
    const payload = new Request("http://localhost/api/brand-kit", {
      method: "PUT",
      body: JSON.stringify({ defaultDisclaimer: "Member must not save this." }),
    });
    expect((await PUT(payload)).status).toBe(403);
    expect((await getBrandKit("cs01-org-a")).defaultDisclaimer).toBeNull();

    const pool = new Pool({ connectionString: env.DATABASE_URL });
    await pool.query(`update member set role = 'admin' where id = 'cs01-member-member-a'`);
    await pool.end();
    const admin = await PUT(new Request("http://localhost/api/brand-kit", {
      method: "PUT",
      body: JSON.stringify({ defaultDisclaimer: "Admin note." }),
    }));
    expect(admin.status).toBe(200);
    actor.userId = null;
    expect((await PUT(new Request("http://localhost/api/brand-kit", {
      method: "PUT",
      body: JSON.stringify({ defaultDisclaimer: "No session." }),
    }))).status).toBe(401);
  });
});
