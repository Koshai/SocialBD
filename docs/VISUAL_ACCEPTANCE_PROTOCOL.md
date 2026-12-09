# Visual acceptance protocol

Functional tests do not establish visual acceptance. A green production build does not either.

## Gates

1. Isolated component fidelity, against the design authority for that component.
2. Composite component fidelity, with the real child components, not substitutes.
3. Integrated page fidelity in the Next.js app at the approved viewport.
4. Regression of components and pages that were already accepted. A new golden is not created to hide a failure.

## Required evidence

Where the gate applies, store:

- The original design reference
- Figma file key, node ID, and revision
- The rendered screenshot
- Measured geometry for major elements (node id, expected box, rendered box)
- Side-by-side image
- Transparent overlay
- Pixel-difference image
- A discrepancy list written independently of any similarity percentage
- The corrected capture
- Written approval for each intentional deviation

Proposed geometry tolerance: **1 CSS pixel** on major elements, pending owner calibration. Colors, font properties, spacing, and radii match the approved spec exactly. Antialiasing may be noted. It does not excuse a missing control, an extra control, clipping, or a structural layout change.

Never stretch a screenshot to force alignment. Never replace or regenerate a reference image to erase a difference.

Keep these classes separate in every report:

- Independent Figma fidelity reference
- Approved implementation regression snapshot
- Responsive behavior check
- Cross-browser compatibility check

A baseline image changes only when the design or the approved behavior changed, a reviewer looked at the actual difference, and the report cites the decision. If the design reference is missing, visual fidelity is **blocked**. Do not invent the specification.

## Capture settings to record every time

| Setting | Rule |
| --- | --- |
| Browser | One pinned Chromium build, recorded in the report |
| Viewport | The size named by the approved frame. Do not invent breakpoints |
| Device pixel ratio | 1 unless the owner approves another |
| Zoom | 100% |
| OS | Record the OS used. Do not treat a Windows capture as proof for another OS |
| Fonts | The same font files the app loads. Bangla uses Noto Sans Bengali |
| Locale | `en` and `bn` when the component has copy |
| Time zone | A fixed zone recorded in the fixture, not the machine default, when time is visible |
| Data | Named fixtures. No production data |
| Motion | Reduced motion, or animations disabled, so captures are stable |

## Responsive matrix

Do not invent layouts. Until the owner approves frames, the only honest viewports are those already implemented and labeled "implementation baseline, not Figma." Add a viewport only when a design or an owner note names it. CS-01E keeps 1280×720 and Pixel 5. It does not add 1440×900. Exact comparison counts any changed RGBA channel. Pixelmatch thresholds are diagnostic only. References are not regenerated when a comparison fails.

## Evidence path

`docs/acceptance/visual/<component-id>/<revision>/`

Do not put unpublished design exports in a public remote. The private wiki may hold copies. The acceptance report in git lists hashes and paths.
