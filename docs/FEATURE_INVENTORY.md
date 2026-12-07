# Feature inventory

Baseline: `main` at `b860ec05a8bf3d1517b7bc12eb2d15e4fca344c4`. Classifications use source references. "Unverified" means the code is present and M0A did not execute the provider or the signed-in workflow.

| Area | Status | Evidence |
| --- | --- | --- |
| Marketing and legal pages | Implemented, navigation only | Routes `/`, `/privacy`, `/terms` returned HTTP 200 on the disposable M0A server |
| Email/password auth | Implemented, unverified beyond the gate | `apps/web/src/lib/auth.ts`, `apps/web/src/app/api/auth/[...all]/route.ts`. `/login` and `/signup` returned 200. `/dashboard` and `/api/posts` returned 307 to `/login` with no session |
| Email delivery | Implemented, unverified; blocked without Resend | `apps/web/src/lib/send-email.ts` |
| Workspaces, members, invitations | Implemented, unverified | Schema `packages/db/src/schema/organization.ts`. UI `dashboard/workspaces/new`, `accept-invitation/[invitationId]` |
| Social account connection | Implemented, unverified; live OAuth blocked by provider apps | Meta `api/meta/connect`, `api/meta/callback`. LinkedIn `api/linkedin/connect`, `api/linkedin/callback`. Table `connected_account` |
| Composer, posts, scheduling | Implemented, unverified | `dashboard/composer`, `dashboard/posts`, `api/posts`, worker `publish-job.ts`. Not executed against providers |
| Calendar | Implemented, unverified | `dashboard/calendar`, `api/posts/calendar` |
| Approval workflow | Implemented, unverified | `dashboard/approvals`, `api/posts/[id]/approve`, `api/posts/[id]/reject` |
| Ideas, campaigns, tags | Implemented, unverified | `dashboard/ideas`, `api/ideas`, `api/campaigns`, `api/tags`, SQL `0005_content_ideas.sql` |
| Media upload and gallery | Implemented, unverified | `api/media/upload`, `api/gallery`, `media-storage.ts`. Public fetch `api/media/publish/[token]` |
| AI captions and ideas | Implemented, unverified; paid calls blocked in M0A | `api/ai/caption`, `api/ai/idea`, `apps/web/src/lib/openai-client.ts` |
| AI Live Agent | Implemented behind a flag, unverified; live Meta and OpenAI blocked | `NEXT_PUBLIC_AGENTS_ENABLED`, `dashboard/agents`, `api/agents`, worker `meta-inbox-job` |
| Meta webhooks | Implemented, unverified | `api/meta/webhook/route.ts` HMAC check and `inbox_event_external_id_idx` |
| Analytics | Implemented, unverified; needs provider tokens | `dashboard/analytics`, `api/analytics`, `packages/db/src/analytics.ts` |
| Localization | Implemented, unverified | Cookie locale `en`/`bn` in `apps/web/src/app/layout.tsx` and `apps/web/src/lib/i18n` |
| Billing and plan limits | Partial / placeholder | `plan-limits.ts` connected-account cap and display name only. Comment: placeholder until BDT billing |
| Background workers | Implemented, startup verified on empty isolated data | `apps/worker/src/index.ts` logged both queues. No job was published |
| Automated tests | Missing | No `test` script. `pnpm test` failed: command not found. No Playwright dependency in the repo |
| Production hosting | Documented, unverified this session | `DEPLOY-LINODE.md` |

## Routes from the production build

The Next.js build listed every App Router page and route handler under `apps/web/src/app`, including auth, posts, media, Meta, LinkedIn, ideas, gallery, agents, analytics, and the dashboard pages. See the M0A build log for the full table. All were dynamic.
