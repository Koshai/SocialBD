import { describe, expect, it } from "vitest";

import { assertTestFetchAllowed } from "../harness/block-outbound.mjs";

describe("server outbound guard", () => {
  it("rejects provider hosts", () => {
    expect(() => assertTestFetchAllowed("https://api.openai.com/v1/images/generations")).toThrow(
      /blocked outbound/,
    );
    expect(() => assertTestFetchAllowed("https://graph.facebook.com/v21.0/me")).toThrow(
      /blocked outbound/,
    );
  });

  it("allows loopback", () => {
    expect(() => assertTestFetchAllowed("http://127.0.0.1:3011/login")).not.toThrow();
  });
});
