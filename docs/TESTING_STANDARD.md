# Testing standard

CS-01A added Vitest and Playwright. CS-01B-R1 and CS-01C run acceptance commands with an explicit environment allow-list. `pnpm test:typecheck` and `pnpm test:build` go through `tests/harness/run-sanitized.mjs`. The preload refuses repository `.env` files and ambiguous or non-allowlisted socket arguments. `pnpm test` is not product acceptance. `pnpm test:security` stays red on R16 and R21. `pnpm test:defects` stays red on R22 and R23. Visual captures run through `pnpm test:cs01:visual` and live in gitignored `test-results/`. Vitest workers start through `tests/harness/run-vitest.mjs` with the acceptance environment and the preload import. See `docs/CS-01-ACCEPTANCE.md`.

Acceptance lifecycle, from the repository root. A compatible production build must exist before any suite that runs `next start`. Known nonzero exits from `pnpm test:defects` and `pnpm test:security` do not skip later commands or teardown.

- `pnpm install --frozen-lockfile`
- `pnpm test:cs01:setup`
- `pnpm test`
- `pnpm test:integration`
- `pnpm test:typecheck`
- `pnpm test:build`
- `pnpm test:e2e`
- `pnpm test:cs01:visual`
- `pnpm test:defects` (expected to fail on R22 and R23)
- `pnpm test:security` (expected to fail on R16 and R21)
- `pnpm test:cs01:teardown`

`pnpm test:cs01:reset` remains available. It is not a substitute for setup.

Setup, reset, and teardown refuse a container that lacks label `queueora.acceptance=cs01b-r1`, image `postgres:16-alpine` or `valkey/valkey:8-alpine`, and a `127.0.0.1` binding on 5436 or 6381. A container name is not enough.

## Layers

| Layer | Purpose | Data |
| --- | --- | --- |
| Unit | Pure rules and small functions | None |
| Characterization | Lock current behavior before a change | Fixtures |
| Component | Render and interaction with React Testing Library | No network |
| Visual | Protocol in `docs/VISUAL_ACCEPTANCE_PROTOCOL.md` | Fixtures |
| Accessibility | axe-core on the isolated component and on the page | Fixtures |
| Database | Drizzle against disposable Postgres | Empty or fixture DB, never production |
| Worker | Publish and inbox jobs | Disposable Valkey and Postgres. Provider stub |
| Provider contract | Recorded HTTP fixtures for Meta, LinkedIn, OpenAI, Resend, and any future payment API | No live calls unless the package names a sandbox |
| End to end | Playwright against `next start` or `next dev` on loopback | Disposable services |
| Security regression | Auth gate, organization scope, webhook signature, media path | Disposable data |
| Recovery | Crash between provider success and status update, when that package exists | Stub provider |

## Groups

- **Fast:** unit, characterization, component. No Docker.
- **Affected:** fast tests plus the integration and visual tests that import the changed component.
- **Full:** every test that exists, including e2e. If e2e is not built, the report says the full group is not established.

An accepted integration requires the applicable tests and the full group that has actually been created. Absence of a suite is reported. It is not a pass.

## Rules

- Do not delete, skip, or loosen a test to go green.
- Do not update a snapshot or golden to go green unless the design revision or the owner approval is in the same change.
- Existing failures stay listed until fixed or the owner accepts an exception in `docs/DECISIONS.md`.
- M0A lint failures are existing failures. They are not waived by this document.
- External social, AI, payment, and email systems use stubs in development tests.
- Internal Postgres and Valkey used for acceptance are real disposable instances.
