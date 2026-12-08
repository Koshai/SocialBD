import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const require = createRequire(path.resolve("packages/db/package.json"));
const pg = require("pg");

const databaseUrl = process.env.DATABASE_URL ?? "";
const mediaRoot = path.resolve(process.env.MEDIA_STORAGE_PATH ?? "");
const password = "Cs01-Fixture-Only-1";

if (process.env.QUEUEORA_CS01 !== "1") {
  throw new Error("QUEUEORA_CS01=1 is required.");
}
if (!databaseUrl.includes(":5436/") || !databaseUrl.endsWith("/queueora_cs01")) {
  throw new Error("Refusing to seed: DATABASE_URL is not the CS-01 database.");
}
if (databaseUrl.includes(":5434/") || databaseUrl.includes("/socialbd")) {
  throw new Error("Refusing to seed a development database.");
}
if (!mediaRoot.includes("queueora-cs01-media")) {
  throw new Error("Refusing to write media outside queueora-cs01-media.");
}
if ((process.env.OPENAI_API_KEY ?? "").trim()) {
  throw new Error("Refusing to seed while OPENAI_API_KEY is set.");
}

const onePixelPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function hashPassword() {
  const candidates = [
    "apps/web/node_modules/better-auth/dist/crypto/password.mjs",
    "node_modules/better-auth/dist/crypto/password.mjs",
  ];
  for (const relative of candidates) {
    try {
      const mod = await import(pathToFileURL(path.resolve(relative)).href);
      if (typeof mod.hashPassword === "function") return mod.hashPassword(password);
    } catch {
      // try the next path
    }
  }
  throw new Error("better-auth hashPassword was not found.");
}

const pool = new pg.Pool({ connectionString: databaseUrl });

const users = [
  ["cs01-user-owner-a", "CS01 Owner A", "cs01-owner-a@example.test"],
  ["cs01-user-member-a", "CS01 Member A", "cs01-member-a@example.test"],
  ["cs01-user-owner-b", "CS01 Owner B", "cs01-owner-b@example.test"],
];

try {
  const passwordHash = await hashPassword();
  const now = new Date();
  await pool.query("DELETE FROM post WHERE id LIKE 'cs01-%'");
  await pool.query("DELETE FROM content_idea WHERE id LIKE 'cs01-%'");
  await pool.query("DELETE FROM workspace_gallery_image WHERE id LIKE 'cs01-%'");
  await pool.query("DELETE FROM connected_account WHERE id LIKE 'cs01-%'");
  await pool.query("DELETE FROM member WHERE id LIKE 'cs01-%'");
  await pool.query("DELETE FROM organization WHERE id LIKE 'cs01-%'");
  await pool.query(`DELETE FROM account WHERE user_id LIKE 'cs01-%'`);
  await pool.query(`DELETE FROM session WHERE user_id LIKE 'cs01-%'`);
  await pool.query(`DELETE FROM "user" WHERE id LIKE 'cs01-%'`);

  for (const [id, name, email] of users) {
    await pool.query(
      `INSERT INTO "user" (id, name, email, email_verified, image, created_at, updated_at)
       VALUES ($1, $2, $3, true, null, $4, $4)`,
      [id, name, email, now],
    );
    await pool.query(
      `INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
       VALUES ($1, $2, 'credential', $2, $3, $4, $4)`,
      [randomUUID(), id, passwordHash, now],
    );
  }

  for (const [id, name, slug] of [
    ["cs01-org-a", "CS01 Org A", "cs01-org-a"],
    ["cs01-org-b", "CS01 Org B", "cs01-org-b"],
  ]) {
    await pool.query(
      `INSERT INTO organization (id, name, slug, logo, metadata, created_at)
       VALUES ($1, $2, $3, null, null, $4)`,
      [id, name, slug, now],
    );
  }

  const memberships = [
    ["cs01-member-owner-a", "cs01-org-a", "cs01-user-owner-a", "owner"],
    ["cs01-member-owner-a-b", "cs01-org-b", "cs01-user-owner-a", "member"],
    ["cs01-member-member-a", "cs01-org-a", "cs01-user-member-a", "member"],
    ["cs01-member-owner-b", "cs01-org-b", "cs01-user-owner-b", "owner"],
  ];
  for (const [id, orgId, userId, role] of memberships) {
    await pool.query(
      `INSERT INTO member (id, organization_id, user_id, role, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, orgId, userId, role, now],
    );
  }

  for (const [id, orgId] of [
    ["cs01-account-a", "cs01-org-a"],
    ["cs01-account-b", "cs01-org-b"],
  ]) {
    await pool.query(
      `INSERT INTO connected_account (
        id, organization_id, platform, provider_account_id, display_name, username,
        picture_url, access_token, token_expires_at, scopes, status, created_at, updated_at
      ) VALUES ($1, $2, 'facebook', $3, $4, null, null, 'fixture-not-a-token', null, null, 'active', $5, $5)`,
      [id, orgId, id, `Fixture ${orgId}`, now],
    );
  }

  await mkdir(path.join(mediaRoot, "cs01-org-a"), { recursive: true });
  await mkdir(path.join(mediaRoot, "cs01-org-b"), { recursive: true });
  await writeFile(path.join(mediaRoot, "cs01-org-a", "cs01-fixture.png"), onePixelPng);
  await writeFile(path.join(mediaRoot, "cs01-org-b", "cs01-fixture.png"), onePixelPng);

  for (const [id, orgId, userId, name] of [
    ["cs01-gallery-a", "cs01-org-a", "cs01-user-owner-a", "Fixture A"],
    ["cs01-gallery-b", "cs01-org-b", "cs01-user-owner-b", "Fixture B"],
  ]) {
    await pool.query(
      `INSERT INTO workspace_gallery_image (
        id, organization_id, uploaded_by_user_id, name, category, media_path, media_mime_type, created_at
      ) VALUES ($1, $2, $3, $4, 'product', $5, 'image/png', $6)`,
      [id, orgId, userId, name, `${orgId}/cs01-fixture.png`, now],
    );
  }

  for (const [id, orgId, userId, title] of [
    ["cs01-idea-a", "cs01-org-a", "cs01-user-owner-a", "CS01 idea A"],
    ["cs01-idea-b", "cs01-org-b", "cs01-user-owner-b", "CS01 idea B"],
  ]) {
    await pool.query(
      `INSERT INTO content_idea (
        id, organization_id, created_by_user_id, title, body, status, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, 'fixture body', 'brainstorm', $5, $5)`,
      [id, orgId, userId, title, now],
    );
  }

  for (const [id, orgId, accountId, userId, body] of [
    ["cs01-post-a", "cs01-org-a", "cs01-account-a", "cs01-user-owner-a", "CS01 draft A"],
    ["cs01-post-b", "cs01-org-b", "cs01-account-b", "cs01-user-owner-b", "CS01 draft B"],
  ]) {
    await pool.query(
      `INSERT INTO post (
        id, organization_id, connected_account_id, created_by_user_id, body, status, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, 'draft', $6, $6)`,
      [id, orgId, accountId, userId, body, now],
    );
  }

  console.log("CS-01 fixtures reset on queueora_cs01.");
} finally {
  await pool.end();
}
