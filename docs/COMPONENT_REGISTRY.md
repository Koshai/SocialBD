# Component registry

Inventory only. A row does not authorize implementation.

Creative Studio ids in `docs/creative-studio/UI.md` and `docs/creative-studio/PACKAGES.md` are proposals from CS-00 (2026-12-07). They are not rows in this registry and are not approved work.

CS-01A (`fbe854b`), CS-01B (`b3e0d16`), and CS-01B-R1 (`0dcbe66`) are accepted as testing infrastructure only, with the limitations in `docs/CS-01-ACCEPTANCE.md`. That is not production application acceptance. CS-01C is accepted as Ideas characterization only. CS-01D is accepted as Create Post characterization only. CS-01E is accepted as visual characterization infrastructure only. CS-01F (`4b95b68`) is accepted as the testing foundation only. See `docs/CS-01F-FINAL-FOUNDATION.md`. SEC-01 (`b416cdd`) is accepted as partial dependency remediation only, not complete dependency security, production security, deployment, visual design, or product acceptance. SEC-01A (Better Auth compatibility and security) and SEC-01B (Vitest and Tinypool) are proposed only and are not started. SEC-01A remains a production release gate. Better Auth and Tinypool advisories are not patched. SEC-02 (`8ba2f70`) is accepted as media containment and actual image validation only, with the bounded limitations in `docs/SEC-02-MEDIA-SECURITY.md`. That is not production security certification, deployment, product, Figma, or SEC-06 acceptance. R16 is remediated. SEC-03 (`500cb94`) is accepted as bounded tenant-relationship remediation only. R21 is remediated in application reads and writes. That is not production security certification, complete tenant isolation, structural database enforcement, deployment, or product acceptance. R23 remains. FIX-01 (`b959b5d`) is accepted as the R22 caption-only composer correction only. That is not production certification, deployment, complete composer, design, or live-provider acceptance. R23 remains. FIX-02 (`066462a`) is accepted as the bounded Ideas image-removal correction, including FIX-02-R1. That is not complete Ideas product acceptance, visual design acceptance, production security certification, or deployment acceptance. R23, R24, and R25 remain. CS-02 is proposed, suspended, and not started. LA-01A (`257350e`) is accepted as application-level live-agent channel exclusivity, including `cbac2a0` and R1 `4d6a38f`. LA-01A-R2 (`462811b`) is accepted as owner and admin Live Agent authorization, including R2 `7645de5` and R2.1 `b67fedb`. That is not database uniqueness, duplicate-reply protection, production live acceptance, or accessibility or pixel-perfect design certification. Direct SQL can bypass the lock. The check-to-provider race remains. R23, R24, R25, and dependency gates remain. LA-01B is not started. See `docs/LA-01A-AGENT-ROUTING.md`. See `docs/FIX-02-IDEAS-IMAGE-REMOVAL.md` and `docs/FIX-01-CAPTION-ONLY-COMPOSER.md`. IMG-03-LIVE-R1 is recorded in `docs/creative-studio/IMG-03-LIVE.md`. IMG-04 is not started. SEC-01A, SEC-01B, SEC-04, SEC-05, SEC-06, and CS-02 are not started. Full-edit Instagram image validation remains open and is not part of FIX-02. See `docs/SEC-03-TENANT-INTEGRITY.md`. See `docs/SEC-01-DEPENDENCY-SECURITY.md`. Results are in `docs/CS-01-ACCEPTANCE.md`. The suite does not mark any feature row accepted. No row is accepted. Functional, visual, accessibility, and integration status are **unverified** because M0A and M0B did not execute those gates. Regression coverage is **none**. Evidence, accepted commit, and last verification date are empty. Design authority is empty because no Figma file is approved (D9). Contracts are not written.

Known limitation for every row: behavior was not exercised under this registry.

## Primitives

| ID | Name | Category | Path |
| --- | --- | --- | --- |
| ui-button | Button | primitive | `packages/ui/src/components/primitives/button.tsx` |
| ui-card | Card | primitive | `packages/ui/src/components/primitives/card.tsx` |
| ui-logo | QueueOra logo | primitive | `packages/ui/src/components/queueora-logo.tsx` |
| ui-tokens | Design tokens | shared style | `packages/ui/src/styles/tokens.css` |

Consumers of the tokens include `apps/web/src/app/globals.css`. Feature components often style themselves instead of using `ui-button`. Dependencies are React 19 and Tailwind 4, as declared in the workspace. That is an implementation fact, not an acceptance result.

## Feature components

Category is `feature` for each path under `apps/web/src/components/`.

| ID | Name | Path |
| --- | --- | --- |
| web-marketing-home | Marketing home | `marketing/marketing-home.tsx` |
| web-legal-shell | Legal page shell | `marketing/legal-page-shell.tsx` |
| web-account-menu | Account menu | `dashboard/account-menu.tsx` |
| web-dash-header | Dashboard header | `dashboard/dashboard-header.tsx` |
| web-sidebar | Sidebar | `dashboard/sidebar-nav.tsx` |
| web-mobile-nav | Mobile nav | `dashboard/mobile-nav.tsx` |
| web-dash-shell | Dashboard shell | `dashboard/dashboard-shell.tsx` |
| web-dash-home | Dashboard home | `dashboard/dashboard-home.tsx` |
| web-dash-overview | Dashboard overview | `dashboard/dashboard-overview.tsx` |
| web-dash-cards | Dashboard nav cards | `dashboard/dashboard-nav-cards.tsx` |
| web-dash-layout | Dashboard layout client | `dashboard/dashboard-layout-client.tsx` |
| web-post-list-card | Post list card | `dashboard/dashboard-post-list-card.tsx` |
| web-placeholder | Placeholder panel | `dashboard/placeholder-panel.tsx` |
| web-auth-form | Auth form | `auth/auth-form.tsx` |
| web-sign-out | Sign out | `auth/sign-out-button.tsx` |
| web-auth-loading | Auth loading | `auth/auth-loading-fallback.tsx` |
| web-composer | Composer form | `composer/composer-form.tsx`. Contract: `docs/CS-01D-COMPOSER.md`. Characterization only, not accepted. |
| web-post-preview | Post preview | `composer/post-preview.tsx` |
| web-post-history | Post history | `composer/post-history-panel.tsx` |
| web-post-list | Post list | `composer/post-list-view.tsx` |
| web-post-list-live | Live post list | `composer/post-list-live.tsx` |
| web-templates | Template picker | `composer/template-picker.tsx` |
| web-boost-link | Facebook boost link | `composer/facebook-boost-link.tsx` |
| web-scheduled | Scheduled card | `composer/overview-scheduled-card.tsx` |
| web-scheduled-live | Live scheduled card | `composer/overview-scheduled-card-live.tsx` |
| web-calendar | Publishing calendar | `calendar/publishing-calendar.tsx` |
| web-approvals | Approvals panel | `approvals/approvals-panel.tsx` |
| web-ideas | Ideas workspace | `ideas/ideas-workspace.tsx`. Contract: `docs/CS-01C-IDEAS.md`. Characterization only, not accepted. |
| web-gallery-picker | Idea gallery picker | `ideas/idea-gallery-picker.tsx` |
| web-agents | Agents workspace | `agents/agents-workspace.tsx` |
| web-analytics | Analytics dashboard | `analytics/analytics-dashboard.tsx` |
| web-accounts | Connected accounts | `connected-accounts/connected-accounts-panel.tsx` |
| web-plan-usage | Plan usage card | `connected-accounts/plan-usage-card.tsx` |
| web-meta-setup | Meta setup card | `connected-accounts/meta-setup-card.tsx` |
| web-li-setup | LinkedIn setup card | `connected-accounts/linkedin-setup-card.tsx` |
| web-channels-card | Channels overview card | `connected-accounts/overview-channels-card.tsx` |
| web-accounts-loading | Accounts loading | `connected-accounts/accounts-loading-fallback.tsx` |
| web-post-modal | Post detail modal | `posts/post-detail-modal.tsx` |
| web-platform-link | Platform post link | `posts/platform-post-link.tsx` |
| web-org-switcher | Organization switcher | `organization/organization-switcher.tsx` |
| web-workspace-gate | Workspace gate | `organization/workspace-gate.tsx` |
| web-workspace-settings | Workspace settings | `organization/workspace-settings.tsx` |
| web-team-invite | Team invite | `organization/workspace-team-invite.tsx` |
| web-create-workspace | Create workspace | `organization/create-workspace-form.tsx` |
| web-overview-workspace | Overview workspace card | `organization/overview-workspace-card.tsx` |
| web-invitation | Accept invitation | `invitation/accept-invitation-client.tsx` |
| web-preferences | Preferences provider | `preferences/preferences-provider.tsx` |
| web-appearance | Appearance controls | `preferences/appearance-controls.tsx` |

## Business services

Category `service`. Paths are under `packages/db/src/` unless noted.

| ID | Name | Path |
| --- | --- | --- |
| svc-posts | Posts | `posts.ts` |
| svc-accounts | Connected accounts | `connected-accounts.ts` |
| svc-ideas | Content ideas | `content-ideas.ts` |
| svc-tags | Tags | `content-tags.ts` |
| svc-campaigns | Campaigns | `campaigns.ts` |
| svc-gallery | Workspace gallery | `workspace-gallery.ts` |
| svc-media | Media storage | `media-storage.ts` |
| svc-media-token | Signed media URL | `media-publish-token.ts` |
| svc-plans | Plan limits | `plan-limits.ts` |
| svc-members | Members | `members.ts` |
| svc-invites | Invitations | `invitations.ts` |
| svc-analytics | Analytics aggregation | `analytics.ts` |
| svc-agents | Reply agents | `reply-agents.ts` |
| svc-worker-publish | Publish job | `apps/worker/src/publish-job.ts` |
| svc-worker-inbox | Inbox job | `apps/worker/src/meta-inbox-job.ts` |

## Integration adapters

Category `adapter`.

| ID | Name | Path |
| --- | --- | --- |
| adp-facebook | Facebook publish and insights | `packages/db/src/facebook-publish.ts`, `facebook-insights.ts` |
| adp-instagram | Instagram publish | `packages/db/src/instagram-publish.ts` |
| adp-linkedin | LinkedIn publish | `packages/db/src/linkedin-publish.ts` |
| adp-meta-oauth | Meta connect and webhook | `apps/web/src/app/api/meta/` |
| adp-linkedin-oauth | LinkedIn connect | `apps/web/src/app/api/linkedin/` |
| adp-openai | OpenAI caption, idea, and agent reply | `apps/web/src/lib/openai-client.ts`, `apps/worker/src/openai-agent-reply.ts` |
| adp-email | Resend email | `apps/web/src/lib/send-email.ts` |

Page routes under `apps/web/src/app` are composition, not separate registry components, until a package splits one out.
