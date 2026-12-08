# QueueOra engineering rules

QueueOra (repository name SocialBD) is an existing Bangladesh-first social media management and AI customer-engagement application. This file is the operational entry point. Read it at the start of every session, then `AGENTS.local.md` when present, the private wiki path recorded there, `docs/SESSION_HANDOFF.md`, `docs/DECISIONS.md`, and `docs/RISK_REGISTER.md`.

## Current mode

QueueOra is on-demand. No application development starts unless the owner approves one component or bounded work package. The previous broad modernization plan is not authorization to code.

The project state after M0B closure is **Dormant**. No implementation package is active. No next component is approved. Resume only when the owner authorizes a package.

The permanent cycle is in `docs/COMPONENT_DEVELOPMENT_STANDARD.md`. The registry is `docs/COMPONENT_REGISTRY.md` and does not authorize work. Review roles are in `docs/INDEPENDENT_REVIEW.md`. Accepted workflow decisions are D8 and D11 through D17 in `docs/DECISIONS.md`. The one-pixel geometry figure in D13 is a proposed calibration, not a certified measurement. Supporting rules:

- `docs/DESIGN_AUTHORITY.md`
- `docs/VISUAL_ACCEPTANCE_PROTOCOL.md`
- `docs/TESTING_STANDARD.md`
- `docs/REGRESSION_POLICY.md`
- `docs/DEFINITION_OF_DONE.md`
- `docs/SESSION_LIFECYCLE.md`

Cursor rules point here. Do not keep a second copy of these requirements in `.cursor/rules`.

M0A findings stay open in `docs/RISK_REGISTER.md` and `docs/M0A_BACKLOG.md`. Do not fix them unless that package is the approved work.

This is a modernization of the current monorepo, not a rewrite. Do not install test tools or change UI until a work package says so.

## Product boundary

- Preserve the working application. Do not replace the framework, database, or queue as a side effect of a feature.
- Do not post, message, or comment on live social accounts unless the task explicitly authorizes a named non-production target.
- Do not call paid AI, payment, or production webhook endpoints during local discovery.
- Do not connect to production databases, production queues, or customer accounts.
- Do not log or commit secrets, access tokens, or session cookies.

## Stack

Observed and required until a decision says otherwise:

- Node.js 20.9 or newer, below 23. The verified local runtime is Node 22.17.1.
- pnpm 11.1.2, as declared in `packageManager`.
- Turborepo, Next.js 16 (`apps/web`), a BullMQ worker (`apps/worker`), Drizzle and PostgreSQL (`packages/db`), Valkey or Redis.
- Do not upgrade dependencies during discovery or while fixing an unrelated defect.

## Layout

- `apps/web` — Next.js dashboard, marketing, and HTTP API routes.
- `apps/worker` — BullMQ consumers for `publish` and `meta-inbox`.
- `packages/db` — schema, SQL under `packages/db/drizzle`, and provider calls.
- `packages/ui` — shared UI.
- `docs/` — charter, architecture, decisions, checklist, risks, and handoff.
- Local-only notes belong in `AGENTS.local.md`. That file is gitignored and must not contain secrets.

## Data and tenancy

- A workspace is an `organization` row. Queries that return customer data take an organization id from the authenticated session.
- Do not add a route that reads or writes posts, media, accounts, ideas, or agents without an organization check.
- OAuth and page tokens are sensitive. New code must not add a second copy of a token in logs, URLs, or client components.

## Schema changes

- Add a new SQL file under `packages/db/drizzle`. Do not edit a migration that has already been applied to a shared database.
- The current runner replays every file and relies on `IF NOT EXISTS`. It does not record a migration history. Treat that as an open reliability gap until a decision adopts a real history table.
- Do not point a migration at a production database.

## Testing and acceptance

- `pnpm test` runs the CS-01 Vitest slice (unit, component, visual utility). It does not mean the product is accepted.
- `pnpm test:security` is expected to fail until the media path prefix check is fixed. Do not weaken it.
- `pnpm test:e2e` runs Playwright against loopback port 3011. Authenticated Ideas and Create Post journeys are not in that suite yet.
- Do not describe a feature as accepted until a recorded check covers it.
- Do not weaken a lint or typecheck failure to make the command pass.
- Manual checks name the command, the data store used, and whether live providers were disabled.

## Working agreement

- Implement only the milestone that is open. M0A is discovery and governance. Do not start feature work from a discovery task.
- Match existing style. Do not reformat unrelated files.
- If a safety rule and a request conflict, keep the safety rule and say what was not done.
- DokanSoft and other local projects are references only. Do not modify them.
