# CS-01E visual verification and accessibility foundation

Accepted as visual characterization infrastructure within this file. This is not product acceptance, security acceptance, visual design acceptance, or Figma fidelity. CS-01D is accepted only as Create Post characterization within `docs/CS-01D-COMPOSER.md`. CS-01F moves captures to `pnpm test:cs01:visual` so functional tests do not contaminate the fixture rows.

## Environment

| Item | Value |
| --- | --- |
| Browser | Chromium, Playwright build v1200 (Chromium 143.0.7499.4) |
| Executable | `%LOCALAPPDATA%\ms-playwright\chromium_headless_shell-1200` |
| OS | Windows |
| Desktop viewport | 1280×720, device pixel ratio 1 |
| Mobile viewport | Pixel 5, device pixel ratio 1 |
| Locale | `en-US` on the browser; app locale from `socialbd-locale` |
| Timezone | `Asia/Dhaka` |
| Zoom | device scale factor forced to 1 |
| Fonts | Geist and Noto Sans Bengali, awaited with `document.fonts.ready` |
| Fixtures | `tests/harness/seed-cs01.mjs` fixed ids |
| 1440×900 | Not added. No approved frame names that viewport. |
| Fixture clock | Synthetic rows use `2030-01-15T04:00:00.000Z` so dashboard draft times do not change between runs. |
| Playwright output | Failure artifacts go to `test-results/playwright` so a later run does not delete `test-results/cs01e`. |

Screenshots are viewport captures. A full-page mobile capture changed height by 20 pixels between two immediate shots, so full-page images are not the comparison surface. Windows font rendering is not a pixel match for another operating system. These captures are implementation characterization, not Figma goldens.

`test-results/cs01e/` holds the local images and `environment.json`. That directory is gitignored.

## Core matrix

32 configurations: login, dashboard, Ideas, and Create Post, each in English and Bangla, light and dark, desktop and Pixel 5. Each test checks the route, the session or anonymous state, the workspace combobox after the page that will be captured has mounted, `html[lang]`, `data-theme`, a visible heading, loaded fonts, and decoded images. The workspace switcher renders a loading label before the select exists. Capturing during that swap changes the header pixels, so the combobox value is required on the destination page. A second viewport shot in the same test must match the first with a zero changed-pixel count. No similarity threshold is used for that check.

## Interactive states

Desktop English light only, under `test-results/cs01e/states/`:

- Ideas: populated, archived empty, create, edit, gallery, AI suggestions.
- Create Post: empty, caption, template, image preview, AI caption, draft, schedule field, idea handoff, empty-save validation.

## Comparison utility

`tests/visual/compare.ts` returns dimensions, changed-pixel count, difference percentage, a difference image, a side-by-side image, and an averaged overlay. Synthetic fixtures detect a one-pixel change, a dimension change, a moved mark, a missing mark, an extra mark, and a clipped mark. A difference does not update a reference image.

## Geometry

`test-results/cs01e/states/geometry.json` records computed style and box values for the composer textarea, a button, and a heading. The one-CSS-pixel figure in D13 is not an accepted tolerance.

## Accessibility

`a11yDelta` treats a new selector, a new rule id, a lower contrast ratio, and a missing previous node as separate results. Login baselines stay in `tests/fixtures/a11y-login.ts`. Composer desktop and the corrected mobile composer both record serious `color-contrast` and `label`. R19 stays open. Production CSS was not changed.

## Mobile composer

The previous Pixel 5 test could sign in again and accept `/dashboard`. `requireActiveOrganization` redirects to `/dashboard` when the session has no active organization, which is true immediately after sign-in and before the dashboard has activated the workspace. The saved owner session already has that organization. The mobile project now runs before the sign-out test, opens the dashboard, checks the workspace combobox, and only then opens `/dashboard/composer`. The test requires that URL and the Bangla title `নতুন পোস্ট`.

## Reference classes

1. Characterization captures in `test-results/cs01e/`.
2. Owner-approved regression references. None were promoted.
3. Figma references. None exist.

A future manifest entry needs component id, source type, Figma file key and node when present, revision, export hash, font and asset provenance, viewport, device pixel ratio, date, and owner approval. Promotion is a separate owner decision.

## Known failures kept outside the green suite

`pnpm test:defects` must exit 1.

- R22: caption-only Save draft, Schedule post, and Submit for approval do not persist.
- R23: owner approval of an unscheduled post stores `draft`, and a later edit is accepted.
- R16 and R21 remain the failing security tests.
- Upload type checks use the declared MIME type.
- The Ideas Remove image control is still not a passing UI test.
