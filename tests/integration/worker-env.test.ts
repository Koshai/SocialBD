import fs from "node:fs";

import { expect, test } from "vitest";

const DENIED = [
  "RESEND_API_KEY",
  "META_APP_SECRET",
  "LINKEDIN_CLIENT_SECRET",
  "CS01_SENTINEL_SHOULD_NOT_LEAK",
  "CS01_PARENT_SENTINEL",
];

test("the vitest worker receives only the synthetic acceptance environment", async () => {
  expect((globalThis as { __CS01_ISOLATION?: string }).__CS01_ISOLATION).toBe("preload");
  expect(process.env.QUEUEORA_CS01).toBe("1");
  expect(process.env.OPENAI_API_KEY).toBe("cs01-synthetic-openai-key");
  for (const key of DENIED) {
    expect(process.env[key], key).toBeUndefined();
  }

  const before = Object.keys(process.env).sort();
  const raw = fs.readFileSync(new URL("../../.env", import.meta.url));
  expect(raw.byteLength).toBe(0);

  await import("../../packages/db/src/load-env.ts");
  expect(Object.keys(process.env).sort()).toEqual(before);
  for (const key of DENIED) {
    expect(process.env[key], key).toBeUndefined();
  }
  expect(process.env.OPENAI_API_KEY).toBe("cs01-synthetic-openai-key");
});
