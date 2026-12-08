# Testing standard

CS-01A added Vitest and Playwright. CS-01B adds `tests/harness/seed-cs01.mjs` for two synthetic organizations. `pnpm test` is not product acceptance. `pnpm test:security` stays red on R16. See `docs/CS-01-ACCEPTANCE.md`.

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
