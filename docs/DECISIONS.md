# Decisions

Accepted decisions are constraints. Proposed items are not implemented and are not product requirements.

## D1. Modernize the existing monorepo

**Status:** Accepted for this program  
**Date:** 2026-12-01

QueueOra continues from SocialBD commit `b860ec05a8bf3d1517b7bc12eb2d15e4fca344c4` on `main`. Work lands in the current Next.js, worker, Drizzle, PostgreSQL, and BullMQ layout.

**Consequences:** No greenfield app and no framework migration unless a later decision accepts one.

## D2. Local disposable data only during discovery

**Status:** Accepted  
**Date:** 2026-12-01

Baseline commands must not use production databases, production queues, customer social accounts, or live publishing. Paid AI and payment calls stay disabled.

**Consequences:** M0A used a throwaway Postgres and Valkey on ports 5435 and 6380, then removed those containers. The Compose file and any existing volume were not reset.

## D3. Governance files live in the repo; the wiki stays private and local

**Status:** Accepted  
**Date:** 2026-12-01

Agent-facing rules are `AGENTS.md` and `.cursor/rules/queueora.mdc`. The private wiki is a local Git repository whose path is recorded only in gitignored `AGENTS.local.md`. It has no remote until the owner confirms the host and visibility.

**Consequences:** `AGENTS.local.md` is gitignored and must not contain secrets.

## D4. Do not mark untested behavior accepted

**Status:** Accepted  
**Date:** 2026-12-01

A feature is accepted only after a recorded automated or manual check. Source inspection alone is "implemented, unverified."

**Consequences:** The M0A feature inventory uses that rule. Lint and typecheck results are evidence about the toolchain, not evidence that publishing works.

## D5. Migration history — proposed, not accepted

**Status:** Proposed  
**Date:** 2026-12-01

The replay script is idempotent because the SQL uses `IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS`. It does not record versions or checksums. A later milestone should adopt one ordered history, either Drizzle's journal or an explicit table, without editing the SQL already applied to shared databases.

**Consequences:** None until the owner accepts the mechanism.

## D6. Publish idempotency — proposed, not accepted

**Status:** Proposed  
**Date:** 2026-12-01

`processPublishJob` calls the provider and then marks the row published. A crash after the provider accepts and before the update can publish twice. Job id is the post id, which deduplicates queue entries, not provider calls.

**Consequences:** None until a design is accepted. M0A did not change the worker.

## D8. Component-first workflow is the permanent development mode

**Status:** Accepted for process only  
**Date:** 2026-12-01

The owner directed that QueueOra stay on-demand and that the next governance step is component isolation, visual fidelity, and regression testing. Broad architecture modernization is not the active plan. No dependency or UI change is included in this decision.

**Consequences:** A session implements one approved component or work package, then stops. DokanSoft desktop constraints are not copied. InventoryPOSLite was the methodology reference at `9dd44ddaf7fd93258855b80e158492d865386d8a` and was not modified.

## D9. Figma authority is pending

**Status:** Accepted as a blocker  
**Date:** 2026-12-02

No QueueOra Figma file is approved. Existing screenshots are not design goldens. Visual fidelity for a component stays blocked until the owner approves a design. An implementation screenshot becomes a regression baseline only through a later explicit approval.

**Consequences:** Do not restyle UI to match an invented spec. `docs/DESIGN_AUTHORITY.md`.

## D10. Storybook is the preferred future isolation environment

**Status:** Accepted as a preference. Implementation not authorized.  
**Date:** 2026-12-02

When an owner-approved UI package needs isolated rendering, Storybook is the preferred tool, using the Vite Next framework after a compatibility check against the Next and React versions in that package. Vitest, React Testing Library, Playwright, axe-core, and pixelmatch remain the proposed test tools.

**Consequences:** Do not install Storybook or those tools until a work package authorizes it. `docs/TOOLCHAIN_EVALUATION.md`.

## D11. One active package

**Status:** Accepted workflow  
**Date:** 2026-12-02

Only one owner-authorized component or bounded work package is in implementation at a time, unless the owner approves an exception in this log.

**Consequences:** Parallel feature work is not the default. `docs/INDEPENDENT_REVIEW.md` allows a later reviewer on that same package. It does not authorize a second implementation.

## D12. Functional and visual gates are separate

**Status:** Accepted workflow  
**Date:** 2026-12-02

Where a component has a user interface, functional acceptance and visual acceptance are both required. Passing one does not pass the other. A non-visual service has no visual gate.

**Consequences:** `docs/VISUAL_ACCEPTANCE_PROTOCOL.md` and `docs/DEFINITION_OF_DONE.md`.

## D13. Geometry tolerance is a proposed calibration

**Status:** Proposed numeric value. The failure rules are accepted.  
**Date:** 2026-12-02

The initial maximum geometry tolerance for a major element is one CSS pixel, to be calibrated against an approved Figma reference. Tolerances must not add up to a meaningful page-level layout shift. Approved colors, typography, spacing, border properties, and assets match exactly. A missing control, unintended clipping, an unexpected control, or an unapproved structural difference is a failure even when the pixel delta is small.

**Consequences:** The one-pixel figure is not a certified measurement until the first approved Figma comparison calibrates it.

## D14. Cumulative regression

**Status:** Accepted workflow  
**Date:** 2026-12-02

Each newly accepted component adds regression coverage for the behavior that was verified. Later acceptance reruns that component's tests, affected dependents, affected journeys, and the full suite that exists. Token, shared style, font, and primitive changes rerun the application-wide visual suite once that suite exists. Untested behavior is not protected.

**Consequences:** `docs/REGRESSION_POLICY.md`. Coverage today is still empty.

## D15. Independent review does not grant owner acceptance

**Status:** Accepted workflow  
**Date:** 2026-12-02

Implementation and verification are sequential roles on one package. A reviewer uses a fresh context and inspects the diff, assertions, command output, and visual evidence. No reviewer marks owner acceptance as passed.

**Consequences:** `docs/INDEPENDENT_REVIEW.md`.

## D16. Security remediation is a separate authorization

**Status:** Accepted  
**Date:** 2026-12-02

M0A security and reliability findings stay open. Dormant status does not mean a production deployment is secure. Remediation starts only when the owner authorizes that maintenance package. Critical dependency advisories in `next` and `better-auth`, plaintext OAuth tokens, and the publish double-post path are the items that need that decision first.

**Consequences:** `docs/M0A_BACKLOG.md`. Production systems are not contacted from governance work.

## D17. Dormant after M0B closure

**Status:** Accepted  
**Date:** 2026-12-02

After this governance commit, the project state is Dormant. No implementation package is active. No next component is approved. The next session does not start development unless the owner authorizes a package.

**Consequences:** `docs/SESSION_HANDOFF.md`.

## D18. Creative Studio discovery — proposed, not accepted

**Status:** Proposed  
**Date:** 2026-12-07

CS-00 records a discovery for promotional image and short video generation in `docs/creative-studio/`. It does not approve a provider, a quota, a Figma file, or any implementation package. CS-01 remains unapproved. Retired APIs called out there (`gpt-image-1`, `POST /v1/videos`, Gemini Veo 3.1 preview ids) must not be integrated.

**Consequences:** None until the owner accepts a follow-on package. Application code is unchanged by this proposal.

## D7. Commercial billing — not a decision

**Status:** Open  
**Date:** 2026-12-01

`packages/db/src/plan-limits.ts` says the plan label is a placeholder until BDT billing ships. Limits come from organization metadata or environment variables. No payment provider is selected in the repo.

**Consequences:** Entitlement enforcement beyond the connected-account count is not an accepted requirement yet. The owner must choose the billing provider and which limits exist.
