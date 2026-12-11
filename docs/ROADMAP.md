# Proposed roadmap

This is a proposal for the owner. It is not an accepted schedule. Items marked "decision" are not product requirements until `docs/DECISIONS.md` accepts them.

## M0A — Discovery and governance

**Scope:** Baseline, inventory, risks, governance, local wiki.  
**Status:** Submitted for review. Do not continue into M0B from the same task.  
**Exit:** This report and the files listed in the handoff.

## M0B — Component workflow (this document set)

**Status:** Governance written. Not a license to implement.  
The earlier M0B text that treated architecture modernization as the next build is withdrawn. Security and reliability items remain in `docs/M0A_BACKLOG.md`.

## M0B-legacy — Decisions (backlog, not active)

**Scope:** Close D5, D6, D7 and the encryption choice.  
**Dependencies:** Owner.  
**Reusable:** Current SQL files and worker.  
**Implementation:** None until each decision is accepted. Writing the decision is the work.  
**Security:** Choose whether tokens stay in the database, move to a secret store, or are encrypted with an app key.  
**Tests:** Not applicable until a decision changes code.  
**Exit:** Accepted or rejected entries in `docs/DECISIONS.md`.  
**Blocking decisions:** All of the above.

## CS-00 — Creative Studio discovery

**Status:** Written 2026-12-07. Not accepted. Not a license to implement.  
**Record:** `docs/creative-studio/CS-00.md`.  
**Proposed next package, if the owner approves one:** CS-01 testing foundation. Do not open it from this roadmap.

## LA-01A — Live agent channel exclusivity

**Status:** Accepted at `257350e` on `fix/la-01a-agent-routing`, including `cbac2a0` and R1 `4d6a38f`. Not a license to start LA-01B or CS-02.  
**Record:** `docs/LA-01A-AGENT-ROUTING.md`.  
**Limit:** Application advisory lock only. No uniqueness migration. Duplicate-reply protection remains LA-01B.

## LA-01A-R2 — Live Agent authorization

**Status:** Accepted at `462811b` on `fix/la-01a-r2-agent-authorization`, including R2 `7645de5` and R2.1 `b67fedb`, from main `0c2fd6c`. Not a license to start LA-01B or CS-02.  
**Record:** `docs/LA-01A-AGENT-ROUTING.md`.  
**Limit:** Owner and admin mutations only. Ordinary 171 plus a dedicated agents suite of 8 (combined non-duplicated 175). No production live acceptance. No accessibility or pixel-perfect certification.

## M1 — Engineering baseline is green

**Scope:** Make lint honest for Node scripts, add a test runner, and keep typecheck and build green. No feature work.  
**Dependencies:** M0B only where a decision changes the test target. Lint cleanup does not need it.  
**Reusable:** Current ESLint and `tsc` scripts.  
**Implementation:** ESLint overrides for `packages/db/scripts`, fix or explicitly defer the React hook lint errors, one test command.  
**Security:** Add a cross-organization access test once a fixture user can be created on a disposable database.  
**Automated tests:** At least one database test and one HTTP auth-gate test.  
**Manual:** None beyond the test log.  
**Exit:** `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` exit 0 on a clean tree.  
**Blocking decisions:** None for the lint and test harness. Dependency upgrades stay out of M1 unless the owner pulls them forward.

## M2 — Tenancy, sessions, and token handling

**Scope:** Prove workspace isolation. Implement the accepted token-storage decision.  
**Dependencies:** M0B encryption decision, M1 test harness.  
**Reusable:** `requireActiveOrganization`, organization foreign keys.  
**Implementation:** Only the gaps the tests expose, plus the accepted token design.  
**Security:** Member role checks on publish, approve, and account disconnect. No token in logs.  
**Automated tests:** Two organizations, same user patterns, denied reads.  
**Manual:** Sign-in, switch workspace, confirm the other workspace's post is absent.  
**Exit:** Tests green and a handoff that names the token design used.  
**Blocking decisions:** Token storage.

## M3 — Publishing reliability

**Scope:** Idempotent publish, ambiguous provider outcomes, and queue/database recovery for the accepted design.  
**Dependencies:** D6.  
**Reusable:** BullMQ job id, post status column, due-post poll.  
**Implementation:** Claim row before the external call, store provider attempt ids, define retry vs already-published.  
**Security:** Worker still uses the connected account for the post's organization only.  
**Automated tests:** Crash-shaped unit tests with a fake provider. No live posts.  
**Manual:** Schedule a post against a declared test page only if the owner provides one. Otherwise the fake provider is the exit.  
**Exit:** A repeated job does not create a second provider post in the fake.  
**Blocking decisions:** D6.

## M4 — Inbox, webhooks, and AI replies

**Scope:** Signature, dedup, and agent authorization tests. Response safeguards from the accepted policy.  
**Dependencies:** A written agent policy (what the agent may say and which events it may answer). That policy is a product requirement; the technical design is a decision.  
**Reusable:** Webhook route, `inbox_event` unique index, agent tables.  
**Implementation:** Tests first. Code changes only for confirmed gaps.  
**Security:** Reject bad signatures. Do not answer another workspace's page.  
**Automated tests:** Signed and unsigned webhook fixtures. Duplicate `external_id`.  
**Manual:** None against production Meta.  
**Exit:** Fixtures pass with OpenAI stubbed.  
**Blocking decisions:** Agent policy text.

## M5 — Entitlements and billing

**Scope:** Whatever limits and provider D7 accepts.  
**Dependencies:** D7.  
**Reusable:** `plan-limits.ts` channel cap.  
**Implementation:** Subscription state and enforcement at the accepted boundaries.  
**Security:** Server-side checks. Client flags are not entitlements.  
**Automated tests:** Over-limit connect is denied. A forged metadata update by a member is denied if that is in scope.  
**Manual:** Checkout only against a provider sandbox.  
**Exit:** Sandbox or a documented "billing deferred" decision.  
**Blocking decisions:** Provider, currency, and limit list.

## Commercial release

**Scope:** Deploy the hardened build using the existing Linode shape unless a hosting decision replaces it. Restore drill. Dependency exceptions documented.  
**Dependencies:** M1 through M5, or an explicit deferral of M5.  
**Reusable:** `DEPLOY-LINODE.md`.  
**Implementation:** Backup, HTTPS, process restart, and a rollback note. No new product surface.  
**Security:** Secrets only on the server. Audit exceptions listed.  
**Automated tests:** The M1 suite on the release commit.  
**Manual:** Owner walkthrough of login, connect (test app), schedule, approve, and calendar on a non-production workspace.  
**Exit:** Owner signs the handoff.  
**Blocking decisions:** Any deferred M0B item that still affects production data.
