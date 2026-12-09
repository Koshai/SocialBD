import { describe, expect, it } from "vitest";

import { a11yDelta, loginA11yBaseline, navFindingTarget } from "../fixtures/a11y-login";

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
    const resolved = a11yDelta(expected.slice(1), expected);
    expect(resolved.resolved).toHaveLength(1);
    const newRule = a11yDelta(
      expected.map((node, index) => (index === 0 ? { ...node, id: "label" } : node)),
      expected,
    );
    expect(newRule.added.some((node) => node.id === "label")).toBe(true);
  });

  it("keeps one identity for equivalent selectors of the same nav element", () => {
    const evidence = { navLabel: "Dashboard", href: "/dashboard/ideas", childIndex: 1 };
    const fromCurrent = navFindingTarget(evidence, 'a[aria-current="page"] > .mt-0\\.5.opacity-80.text-xs');
    const fromHref = navFindingTarget(evidence, 'a[href$="ideas"] > .mt-0\\.5.opacity-80.text-xs');
    expect(fromCurrent).toBe(fromHref);
    const otherChild = navFindingTarget({ ...evidence, childIndex: 0 }, 'a[href$="ideas"] > .block');
    const otherPage = navFindingTarget({ ...evidence, href: "/dashboard/composer" }, 'a[href$="composer"] > .block');
    expect(otherChild).not.toBe(fromCurrent);
    expect(otherPage).not.toBe(fromCurrent);
    expect(navFindingTarget(null, "button.new")).toBe("button.new");
  });
});
