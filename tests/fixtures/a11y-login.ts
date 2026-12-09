export type A11yNode = {
  id: string;
  impact: string | null;
  target: string;
  fg: string | null;
  bg: string | null;
  ratio: number | null;
};

const desktopOnly: A11yNode[] = [
  {
    id: "color-contrast",
    impact: "serious",
    target: 'div[aria-label="Language"] > .bg-primary.text-white.shadow-sm',
    fg: "#ffffff",
    bg: "#0d9488",
    ratio: 3.74,
  },
  {
    id: "color-contrast",
    impact: "serious",
    target: 'div[aria-label="Theme"] > .bg-primary.text-white.shadow-sm',
    fg: "#ffffff",
    bg: "#0d9488",
    ratio: 3.74,
  },
];

const sharedContrast: A11yNode[] = [
  {
    id: "color-contrast",
    impact: "serious",
    target: ".text-\\[var\\(--sb-accent\\)\\]",
    fg: "#f97316",
    bg: "#ffffff",
    ratio: 2.8,
  },
  {
    id: "color-contrast",
    impact: "serious",
    target: ".disabled\\:pointer-events-none",
    fg: "#ffffff",
    bg: "#0d9488",
    ratio: 3.74,
  },
  {
    id: "color-contrast",
    impact: "serious",
    target: "a",
    fg: "#0d9488",
    bg: "#ffffff",
    ratio: 3.74,
  },
];

export const loginA11yBaseline: Record<string, A11yNode[]> = {
  "desktop-public": [...desktopOnly, ...sharedContrast],
  mobile: sharedContrast,
};

export function navFindingTarget(
  evidence: { navLabel: string; href: string; childIndex: number } | null,
  rawTarget: string,
) {
  if (!evidence) return rawTarget;
  return `nav[aria-label="${evidence.navLabel}"] a[href="${evidence.href}"] > :nth-child(${evidence.childIndex + 1})`;
}

export function a11yDelta(actual: A11yNode[], expected: A11yNode[]) {
  const key = (node: A11yNode) => `${node.id}|${node.target}`;
  const expectedByKey = new Map(expected.map((node) => [key(node), node]));
  const actualByKey = new Map(actual.map((node) => [key(node), node]));
  const added = actual.filter((node) => !expectedByKey.has(key(node)));
  const resolved = expected.filter((node) => !actualByKey.has(key(node)));
  const worsened = actual.filter((node) => {
    const previous = expectedByKey.get(key(node));
    return previous?.ratio != null && node.ratio != null && node.ratio < previous.ratio;
  });
  return { added, resolved, worsened };
}
