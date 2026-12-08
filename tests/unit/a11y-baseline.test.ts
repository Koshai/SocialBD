import { describe, expect, it } from "vitest";

import { a11yDelta, loginA11yBaseline } from "../fixtures/a11y-login";

describe("accessibility baseline comparison", () => {
  it("rejects a new violating node and a worse ratio", () => {
    const expected = loginA11yBaseline.mobile;
    const extra = a11yDelta(
      [...expected, { id: "button-name", impact: "serious", target: "button.new", fg: null, bg: null, ratio: null }],
      expected,
    );
    expect(extra.added).toHaveLength(1);
    const worse = a11yDelta(
      expected.map((node, index) => (index === 0 ? { ...node, ratio: 1.2 } : node)),
      expected,
    );
    expect(worse.worsened).toHaveLength(1);
  });
});
