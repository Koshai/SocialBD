# Design authority

Adapted from DokanSoft Figma rules for a React and Next.js web app. Desktop WebView2 capture rules are not used.

## Hierarchy

Use the highest source that exists. Do not skip a higher source because a lower one is easier to capture.

1. Owner-approved Figma design.
2. Original exported assets and the exact design properties taken from that revision.
3. A version-pinned component specification that cites the file key, node ID, and revision.
4. Independently exported Figma reference images (PNG metadata or export log shows Figma as the producer).
5. An owner-approved implementation regression snapshot.

A screenshot of the running QueueOra app may become item 5 only after the owner approves that file as a regression baseline. It is not Figma fidelity. CS-01E and CS-01F captures are characterization only. Fourteen of 47 CS-01F captures were not byte-identical across two runs and are not eligible as exact-pixel references. No Creative Studio Figma file is approved. The one-CSS-pixel note in D13 is not an accepted tolerance.

## Traceability

Every visual change records:

- Figma file key
- Node ID
- Design revision (version id or file hash)
- SHA-256 of each original asset used

If any of those are missing, the visual change is blocked. Do not invent the specification.

## Properties that must match the approved spec

- Font family, weight, size, line height, and the actual font files loaded (today: `Geist` and `Noto Sans Bengali` via `next/font` in `apps/web/src/app/layout.tsx`)
- Colors and tokens
- Spacing, size, radius, and geometry
- Icons and original assets, not cropped screenshots used as icons
- Layout and only the responsive behavior the design or the owner approved
- Hover, focus, active, disabled, and loading
- Empty, error, and populated
- English and Bangla
- Accessibility names, contrast, and keyboard behavior
- Light and dark themes only where a design or an existing approved theme exists

## No approved Figma yet

QueueOra has no approved Figma file key in the repository. Existing UI must not be restyled until the owner approves a reference for that component. The current tokens in `packages/ui/src/styles/tokens.css` are implementation facts, not a certified design system.

## Intentional deviation

A deviation is allowed only when the acceptance report quotes the owner's approval and names the node, the property, and the reason.
