import { spawnSync } from "node:child_process";

import { describe, expect, it } from "vitest";

import { acceptanceEnv, assertTcpAllowed } from "../harness/acceptance-env.mjs";

describe("sanitized process and TCP guard", () => {
  it("allows only the disposable ports", () => {
    expect(() => assertTcpAllowed("127.0.0.1", 5436)).not.toThrow();
    expect(() => assertTcpAllowed("1.1.1.1", 443)).toThrow(/blocked TCP/);
  });

  it("does not pass a sentinel into the acceptance environment", () => {
    process.env.CS01_SENTINEL_SHOULD_NOT_LEAK = "set-only-on-the-parent";
    const result = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", "if (process.env.CS01_SENTINEL_SHOULD_NOT_LEAK) process.exit(2); if (process.env.DATABASE_URL?.includes('queueora_cs01')) process.exit(0); process.exit(3);"],
      { env: acceptanceEnv() },
    );
    delete process.env.CS01_SENTINEL_SHOULD_NOT_LEAK;
    expect(result.status).toBe(0);
  });
});
