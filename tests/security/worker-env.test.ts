import fs from "node:fs";

import { expect, test } from "vitest";

test("the security worker does not load repository dotenv values", async () => {
  expect((globalThis as { __CS01_ISOLATION?: string }).__CS01_ISOLATION).toBe("preload");
  expect(process.env.OPENAI_API_KEY).toBe("cs01-synthetic-openai-key");
  expect(process.env.RESEND_API_KEY).toBeUndefined();
  expect(process.env.META_APP_SECRET).toBeUndefined();
  expect(process.env.LINKEDIN_CLIENT_SECRET).toBeUndefined();
  expect(process.env.CS01_PARENT_SENTINEL).toBeUndefined();
  const before = Object.keys(process.env).length;
  expect(fs.readFileSync(new URL("../../.env", import.meta.url)).byteLength).toBe(0);
  await import("../../packages/db/src/load-env.ts");
  expect(Object.keys(process.env).length).toBe(before);
});
