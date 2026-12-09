import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { acceptanceEnv, assertAcceptanceEnv } from "../harness/acceptance-env.mjs";

const require = createRequire(path.resolve("packages/db/package.json"));
const { Pool } = require("pg");
const Redis = createRequire(path.resolve("apps/web/package.json"))("ioredis");

const env = acceptanceEnv();
assertAcceptanceEnv(env);

describe("disposable postgres and valkey", () => {
  it("sees the migrated schema, then a fresh reset removes uuid rows and queue keys", async () => {
    const pool = new Pool({ connectionString: env.DATABASE_URL });
    const stray = randomUUID();
    try {
      const tables = await pool.query("select to_regclass('public.organization') as name");
      expect(tables.rows[0].name).toBe("organization");
      await pool.query(
        `insert into "user" (id, name, email, email_verified, created_at, updated_at)
         values ($1, 'stray', $2, true, now(), now())`,
        [stray, `${stray}@example.test`],
      );
    } finally {
      await pool.end();
    }

    const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1 });
    await redis.set("cs01:probe", "1");
    expect(await redis.ping()).toBe("PONG");
    await redis.quit();

    execFileSync(process.execPath, ["tests/harness/lifecycle.mjs", "reset"], { stdio: "inherit" });

    const after = new Pool({ connectionString: env.DATABASE_URL });
    try {
      const gone = await after.query(`select id from "user" where id = $1`, [stray]);
      expect(gone.rowCount).toBe(0);
      const fixture = await after.query(`select id from organization where id = 'cs01-org-a'`);
      expect(fixture.rowCount).toBe(1);
    } finally {
      await after.end();
    }

    const redisAfter = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1 });
    expect(await redisAfter.get("cs01:probe")).toBeNull();
    await redisAfter.quit();
  });
});
