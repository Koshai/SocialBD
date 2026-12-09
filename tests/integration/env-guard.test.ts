import { describe, expect, it } from "vitest";

import { acceptanceEnv, assertAcceptanceEnv, assertDatabaseUrl, assertMediaPath, assertRedisUrl, assertTcpAllowed } from "../harness/acceptance-env.mjs";

describe("acceptance environment guards", () => {
  it("accepts the disposable endpoints", () => {
    expect(() => assertAcceptanceEnv(acceptanceEnv())).not.toThrow();
  });

  it("rejects a production-like host that copies the port and database name", () => {
    expect(() => assertDatabaseUrl("postgresql://postgres:postgres@db.example.com:5436/queueora_cs01")).toThrow(/loopback/);
  });

  it("rejects the Compose database", () => {
    expect(() => assertDatabaseUrl("postgresql://postgres:postgres@127.0.0.1:5434/socialbd")).toThrow();
  });

  it("rejects the Compose queue port", () => {
    expect(() => assertRedisUrl("redis://127.0.0.1:6379/0")).toThrow(/6381/);
  });

  it("rejects a sibling media directory", () => {
    expect(() => assertMediaPath("storage/queueora-cs01-media-evil")).toThrow(/acceptance directory/);
  });

  it("rejects a non-loopback TCP destination", () => {
    expect(() => assertTcpAllowed("api.openai.com", 443)).toThrow(/blocked TCP/);
  });

  it("rejects a development service on another loopback port", () => {
    expect(() => assertTcpAllowed("127.0.0.1", 5434)).toThrow(/blocked TCP/);
  });
});
