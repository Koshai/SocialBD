# CS-01F final integrated foundation

Submitted, not accepted. This closes the testing-foundation series. It is not visual design acceptance, Figma fidelity, complete accessibility compliance, or production application acceptance.

CS-01E (`a490bb0`) is accepted as visual characterization infrastructure within `docs/CS-01E-VISUAL.md`. That acceptance does not promote any screenshot to an owner-approved regression reference.

## Checkpoints

| Package | Commit | Status |
| --- | --- | --- |
| CS-01A | `fbe854b` | Testing infrastructure accepted |
| CS-01B | `b3e0d16` | Authenticated fixtures accepted |
| CS-01B-R1 | `0dcbe66` | Stabilization accepted |
| CS-01C | `33a7f83` | Ideas characterization accepted within `docs/CS-01C-IDEAS.md` |
| CS-01D | `15227fd` | Create Post characterization accepted within `docs/CS-01D-COMPOSER.md` |
| CS-01E | `a490bb0` | Visual characterization infrastructure accepted within its verified scope |
| CS-01F | this commit | Submitted, not accepted |

## What changed in CS-01F

Visual captures run in `pnpm test:cs01:visual` (`playwright.visual.config.ts`). That command resets the disposable database before it starts and does not run the functional browser tests that insert extra drafts. `pnpm test:e2e` no longer includes the visual specs. `pnpm test:regression` runs the unit, integration, functional browser, visual browser, and security commands. Security and defect commands stay red.

`exactCompare` compares decoded RGBA channels. `comparePng` remains the diagnostic pixelmatch path, including its color threshold. A one-channel change that threshold `0.1` ignores fails exact mode. References are not rewritten on failure.

Geometry is measured on the visible caption field, Save draft button, and New post heading after they are scrolled into view. Width and height must be nonzero and the top must sit inside the 720px desktop viewport.

Ideas and Create Post accessibility baselines cover desktop and Pixel 5. The gate fails a new serious or critical node, a new rule, a worse contrast ratio, or a disappeared finding. Existing contrast and label findings stay in the baseline. R19 stays open. Keyboard entry into the caption and the template confirm dialog are checked. Login, dashboard, and the other theme and locale combinations are not accessibility-gated.

## Commands

| Command | Role |
| --- | --- |
| `pnpm test:cs01:setup` / `reset` / `teardown` | Disposable Postgres, Valkey, and media |
| `pnpm test` | Unit, component, and visual utility tests |
| `pnpm test:integration` | Disposable services and worker environment |
| `pnpm test:e2e` | Functional browser characterization. 35 tests after the visual split. Previously 70, which included the visual specs |
| `pnpm test:cs01:visual` | 32 core captures, 15 interactive states, geometry, and Ideas/Create Post accessibility. 45 tests including session setup |
| `pnpm test:defects` | R22 and R23. Must exit 1 |
| `pnpm test:security` | R16 and R21 fail. Two other security tests pass |
| `pnpm test:typecheck` / `pnpm test:build` | Sanitized, uncached |
| `pnpm test:regression` | Unit, integration, functional e2e, visual e2e, then security |

## Repeatability

Two visual runs wrote `test-results/cs01f-a` and `test-results/cs01f-b`. The local report is `test-results/cs01f-repeatability.json`. 33 of 47 captures were SHA-256 and RGBA identical. 14 differed by 1 to 63 pixels at 1280×720 and are not eligible as exact-pixel regression references:

- Desktop Ideas, all four locale and theme combinations.
- Ideas interactive states: populated, empty, create, edit, gallery, AI.
- Composer interactive states: template, image, draft, handoff.

No tolerance was introduced and nothing was masked. No capture was promoted.

## Known defects still red

R16 media path containment. R21 foreign campaign association. R22 caption-only save, schedule, and submit. R23 is an edit-rejection expectation after approval. Later remediation must also prove that a material edit cannot publish on a stale approval, including the database revision and the queue. R19, R20, declared-MIME upload checks, the Ideas Remove-image gap, dependency advisories, the missing provider timeout, process-level network isolation, and unverified worker cancellation stay open. This package does not fix them.

## Release gates still ahead

No Creative Studio Figma file is approved. Characterization is not design fidelity. Security and known-defect gates are red, so the product is not accepted. R21 remediation is required before CS-02. Do not start CS-02 from this document.
