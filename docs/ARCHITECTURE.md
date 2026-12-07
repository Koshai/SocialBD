# Architecture

QueueOra is a TypeScript monorepo. One Next.js process serves the UI and HTTP API. One worker process consumes queues. Both use the same PostgreSQL database and the same Valkey or Redis instance. Shared schema and provider calls live in `@socialbd/db`.

This describes the tree at baseline commit `b860ec05a8bf3d1517b7bc12eb2d15e4fca344c4` on `main`. It is not a target redesign.

## Runtime

| Piece | Location | Role |
| --- | --- | --- |
| Web | `apps/web` | Next.js 16.2.6 App Router, port 3001 in `apps/web/package.json` `dev` script |
| Worker | `apps/worker/src/index.ts` | BullMQ workers for `publish` and `meta-inbox`; 60s due-post poll |
| Database package | `packages/db` | Drizzle schema, SQL files, Meta, LinkedIn, media, plans |
| UI | `packages/ui` | Shared components and tokens |
| Compose | `docker-compose.yml` | PostgreSQL 16 on host port 5434, Valkey 8 on host port 6379 |
| Deploy notes | `DEPLOY-LINODE.md` | Linode VPS, same process shape. Not executed in M0A |

`README.md` says the web app is http://localhost:3000 and pnpm 9+. The dev script binds 3001, `packageManager` is pnpm 11.1.2, and `.env.example` comments mention both ports.

## Request path

Browser or provider HTTP request → Next.js route in `apps/web/src/app` → session helper `requireActiveOrganization` for dashboard APIs → functions in `packages/db` → PostgreSQL, filesystem media, or an external HTTP API.

Publishing path: post row in PostgreSQL → BullMQ job id equal to the post id → `apps/worker/src/publish-job.ts` → Facebook, Instagram, or LinkedIn → `markPostPublished` or `markPostFailed`.

Inbox path: `POST /api/meta/webhook` → `inbox_event` row → BullMQ `meta-inbox` → worker reply code. Reply text can call OpenAI when a key is present.

## Persistence

SQL files `packages/db/drizzle/0000_auth.sql` through `0008_reply_agents.sql` create users, sessions, organizations, members, invitations, connected accounts, posts, campaigns, tags, ideas, gallery images, reply agents, and inbox events.

`pnpm db:migrate:all` runs `packages/db/scripts/migrate-all.mjs`, which executes those files in name order. There is no `drizzle/meta` journal and no migration history table. `pnpm db:migrate` is `drizzle-kit migrate`, which is a different entry point from the script runner.

OAuth tokens for connected accounts are `text` columns on `connected_account` (`packages/db/src/schema/connected-account.ts`). They are not encrypted by application code.

Media bytes are files under `MEDIA_STORAGE_PATH`, default `storage/uploads`, stored as `{organizationId}/{fileId}.ext`.

## Tenancy

`organization` is the workspace. `member.role` is a text role. The active workspace is stored on the session (`active_organization_id` in `0001_organizations.sql`).

## What this document does not decide

Billing, migration history, token encryption, and publish idempotency are recorded as open decisions in `docs/DECISIONS.md`. They are not accepted product requirements by themselves.
