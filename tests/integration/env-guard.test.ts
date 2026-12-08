import { describe, expect, it } from "vitest";

import { assertCs01TestEnvironment } from "../harness/assert-test-env";

describe("CS-01 environment guard", () => {
  it("rejects the Compose database and a provider key", () => {
    expect(() =>
      assertCs01TestEnvironment({
        QUEUEORA_CS01: "1",
        DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:5434/socialbd",
        REDIS_URL: "redis://127.0.0.1:6381",
        MEDIA_STORAGE_PATH: "C:/tmp/queueora-cs01-media",
        OPENAI_API_KEY: "",
      }),
    ).toThrow(/5436|Refusing/);
  });

  it("rejects an unmarked environment", () => {
    expect(() => assertCs01TestEnvironment({})).toThrow(/QUEUEORA_CS01/);
  });

  it("accepts only the dedicated CS-01 endpoints", () => {
    expect(() =>
      assertCs01TestEnvironment({
        QUEUEORA_CS01: "1",
        DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:5436/queueora_cs01",
        REDIS_URL: "redis://127.0.0.1:6381",
        MEDIA_STORAGE_PATH: "C:/tmp/queueora-cs01-media",
        OPENAI_API_KEY: "",
      }),
    ).not.toThrow();
  });
});
