import { spawnSync } from "node:child_process";

import { describe, expect, it } from "vitest";

import { acceptanceEnv, assertTcpAllowed, parseConnectArgs } from "../harness/acceptance-env.mjs";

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

  it("fails closed on ambiguous or unauthorized socket arguments", () => {
    expect(() => parseConnectArgs([80])).toThrow(/ambiguous/);
    expect(() => parseConnectArgs(["\\\\.\\pipe\\queueora"])).not.toThrow();
    expect(() => parseConnectArgs([{ port: 443 }])).toThrow(/ambiguous/);
    expect(() => parseConnectArgs([{ path: "/tmp/sock" }])).not.toThrow();
    expect(() => parseConnectArgs([{}])).toThrow(/ambiguous/);
    expect(() => parseConnectArgs([{ fd: 3 }])).toThrow(/ambiguous/);
    expect(() => parseConnectArgs([443, "203.0.113.10"])).toThrow(/blocked TCP/);
    expect(() => parseConnectArgs([{ host: "127.0.0.1", port: 5436 }])).not.toThrow();
    expect(() => parseConnectArgs([[{ host: "203.0.113.10", port: 443 }, null]])).toThrow(/blocked TCP/);
  });

  it("rejects an unauthorized connect before the socket proceeds", () => {
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        "./tests/harness/acceptance-preload.mjs",
        "--input-type=module",
        "-e",
        "import net from 'node:net'; try { net.connect(443, '203.0.113.10'); process.exit(2); } catch { process.exit(0); }",
      ],
      { env: acceptanceEnv() },
    );
    expect(result.status).toBe(0);
  });

  it("keeps the sanitized build environment free of a parent sentinel", () => {
    process.env.CS01_SENTINEL_SHOULD_NOT_LEAK = "set-only-on-the-parent";
    const result = spawnSync(process.execPath, ["tests/harness/run-sanitized.mjs", "probe"], {
      env: process.env,
    });
    delete process.env.CS01_SENTINEL_SHOULD_NOT_LEAK;
    expect(result.status).toBe(0);
  });
});
