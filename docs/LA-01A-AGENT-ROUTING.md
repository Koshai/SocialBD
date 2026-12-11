# LA-01A live agent tenant isolation and routing

Accepted as the live-agent routing correction at `257350ecd84e28b2977b9ae81fc68dcc622811e9`, including R1 (`4d6a38f`) and R1.1 (`257350e`). The first implementation is `cbac2a0b023b9f03fbed6df43cc21369878d2239`, parent `4d8a2762c00accf5865c55610c985319bfe0d513`. This is not production live acceptance, database uniqueness, duplicate-reply protection, or a role-policy change. CS-02 stays suspended. LA-01B is not started.

## What changed

Webhook routing no longer picks the newest enabled agent and no longer falls back to an agent that does not handle the event. Zero matches stop. More than one handling match is `ambiguous_enabled_agents` and nothing is queued. Facebook events match only an active `facebook_page` row with that Page id. Instagram events match an active Instagram row by Instagram id, or by the stored `page:{id}` username marker. A shared access token is not used to swap a Page agent and an Instagram agent.

The worker rechecks the stored event, agent, and account before website lookup, reply generation, or delivery. Organization, account id, enabled state, active status, platform, provider identity, and the messenger or comment flag must agree. A stored agent id that fails those checks is not replaced with a different workspace. Skip reasons are short codes. Tokens, raw provider bodies, and conversation text are not written in those logs.

Enabling an agent still uses the existing membership check. Any active member of the organization may create, enable, disable, or delete an agent. This package does not add an owner or admin gate.

## Channel lock

R1 serializes activation with one PostgreSQL transaction-scoped advisory lock. The key is `platform:providerAccountId`, hashed with `hashtextextended(key, 0)`. Create-with-enabled, enable, and a configuration save that leaves the agent enabled all lock, re-read other active connections, and write in that same transaction. A second live agent throws `LiveAgentConflictError`. The API returns 409. Disable takes the same lock so a concurrent enable waits. Each transaction locks one channel, so two channels cannot deadlock each other. A hash collision is a residual false serialization, not a bypass. There is no process-local mutex and no new migration.

Routing counts enabled agents on active connections for that canonical channel before messenger, comment, or mention flags. Two enabled agents with disjoint flags are still `ambiguous`. A Facebook Page and a linked Instagram account are different channels: the Instagram key is `instagram` plus the Instagram user id.

Reconnect sets the account active for publishing inside the same lock. If this account's agent is enabled and another active connection already has an enabled agent, this agent is set `enabled=false`. An already disabled agent stays disabled. Replies are not turned on. Two simultaneous reconnects of previously inactive enabled agents serialize: the first keeps its agent enabled, and the second turns its own agent off. That is lock order, not a scored winner, and it does not disable the other workspace.

The worker still validates before generation. Immediately before delivery it re-reads the event, agent, account, flags, and the single-live-agent count. Send and comment reply use that current account for the token, provider identity, and destination. A system prompt, language, or tone change during generation discards the reply (`agent_config_changed_before_delivery`). Identity or authorization changes skip with `channel_changed_before_delivery`. The database transaction is not held across generation or the provider call. The interval between that re-read and the HTTP request can still deliver a reply that a later change would have rejected. Durable idempotency remains LA-01B.

Enable and enabled-save lock the channel, then re-read the account. Exclusivity uses that post-lock status. If platform or provider account id changed while waiting, the transaction writes nothing and the operation locks the new identity and checks again. Reconnect already locks the destination identity before it marks the account active. Disable re-reads under the same lock and does not turn an agent on.

Owners can list conflicts without changing data:

```sql
select a.platform, a.provider_account_id, count(*)
from reply_agent r
join connected_account a
  on a.id = r.connected_account_id and a.organization_id = r.organization_id
where r.enabled and a.status = 'active'
group by 1, 2
having count(*) > 1;
```

Turn extra agents off in the product, or set `enabled` false. Do not delete the account, posts, or inbox history, and do not pick a winner automatically.

Removing an association is not this package. Duplicate reply suppression is LA-01B and is not claimed.

## Role policy

Agent create, enable, disable, and delete remain available to any active member of the current organization. Owner and admin are not required. That policy is unchanged.

## Verification

LA-01A cycle, kept as the previous baseline: unit 46 passed and 1 Windows file-symlink skip, integration 12, typecheck 0, build `yXee4w3oROZX-BuMIxFED`, E2E 45, visual 45, defects 7 passed and 1 failed (R23), security 5, teardown 0, injected env 0. Ordinary passing executions were 46 + 12 + 45 + 45 = 148. The typecheck-failed cycle before that is not evidence.

R1 cycle on the same branch, parent `cbac2a0`: unit 46 passed and 1 Windows file-symlink skip, integration 24, typecheck 0, build `rLq6Cz0b6zM7FmqWYay7H`, E2E 45, visual 45, defects 7 passed and 1 failed, security 5, teardown 0, injected env 0. Ordinary passing executions: 46 + 24 + 45 + 45 = 160. The 12 new integration tests call the production enable, create, reconnect, and worker functions against disposable Postgres.

R1.1 cycle, parent `4d6a38f`: unit 46 passed and 1 Windows file-symlink skip, integration 30, typecheck 0, build `v4fD54m0tOG5qz6d9o_Nn`, E2E 45, visual 45, defects 7 passed and 1 failed (R23), security 5, teardown 0, injected env 0. Ordinary passing executions: 46 + 30 + 45 + 45 = 166. The six added tests cover the stale active status, the enabled save, an identity change under the lock, a rotated token, a shared Instagram alias, and an instruction change during generation.

R23 failed at `tests/defects/r23.spec.ts:35`, `expect(edit.ok()).toBe(false)`, after the member denial (`403`) and the owner approval (`200`). The stored status and body assertions on the following lines were not reached. That is the material-edit assertion. It remains open and was not changed.

## Owner acceptance

Accepted on `fix/la-01a-agent-routing` at `257350ecd84e28b2977b9ae81fc68dcc622811e9`. Preserved checkpoints: main baseline `4d8a276`, LA-01A `cbac2a0`, LA-01A-R1 `4d6a38f`, LA-01A-R1.1 `257350e`. Independent review reproduced 160 ordinary passing executions on R1 and then required the stale-status and stale-delivery corrections in R1.1. Owner acceptance covers the whole chain.

Accepted regression: unit/component 46 passed and 1 Windows file-symlink skip; integration 30; E2E 45; visual 45; ordinary total 166; security 5; defects 7 passed and 1 failed (R23); fresh uncached typecheck and build passed (`v4fD54m0tOG5qz6d9o_Nn` on the R1.1 implementation cycle); injected env 0; teardown passed. Earlier cycles remain recorded above and are not replaced by this total.

Exclusivity is application-level. Activation takes a transaction advisory lock and re-reads account state after the lock. There is no database uniqueness constraint. Direct SQL can still store two enabled agents. Owners reconcile existing conflicts by turning extra agents off. Do not delete accounts, posts, or inbox history, and do not pick a winner automatically. The read-only conflict query is in the channel-lock section.

The worker rechecks immediately before the provider request and sends with that current account. A change between that check and the HTTP request can still deliver. Duplicate-reply protection is LA-01B. At LA-01A acceptance, any active member could change an agent. LA-01A-R2 replaces that with the owner and admin rule below. Production accounts were not used for acceptance. R23, R24, R25, and the dependency gates remain open.

## LA-01A-R2

Accepted with R2.1 and R2.2 on `fix/la-01a-r2-agent-authorization`. Checkpoints: main `0c2fd6c`, R2 `7645de5`, R2.1 `b67fedb`, R2.2 `462811b`. Agent B verified the authorization correction, reproduced the ordinary 171, and passed the feature-enabled browser behavior. Owner acceptance covers the whole chain.

Owner and admin may view, create, edit, enable, disable, and delete a Live Agent. An ordinary member may read agents in the active workspace and receives 403 on POST, PATCH, and DELETE. The role comes from the membership row for the session organization. A client-supplied role or organization id is ignored. A sole member does not gain Live Agent writes. List and conflict reads join the agent and connected account on both id and organization, so a corrupt link does not return the other account's name, provider id, prompt, or token. A conflict names the other workspace only when the user is a member there. Channel exclusivity and worker validation are unchanged. The agents screen stays behind `NEXT_PUBLIC_AGENTS_ENABLED`, which the acceptance build leaves unset, so the shared browser suite does not open that screen and the visual baselines stay as they are. Permission presentation is covered by the component test in English and Bangla, with the mutation controls disabled for a member.

R2 cycle: unit/component 48 passed and 1 Windows file-symlink skip, integration 33, typecheck 0, build `buIFiCOI8NmECTfMuoDHw`, E2E 45, visual 45, defects 7 passed and 1 failed (R23 at the material-edit assertion), security 5, teardown 0, injected env 0. Ordinary passing executions: 48 + 33 + 45 + 45 = 171. The previous accepted 166 remain the LA-01A baseline.

A later feature-off rerun on this branch, after the separate agents build configuration, repeated that ordinary count with build `CSUN_Y13ydQ3ZXLlwqzIj`. It is the same 171 and is not added again.

## LA-01A-R2.1

Permanent browser coverage uses a second acceptance configuration. `agentsAcceptanceEnv()` is the ordinary acceptance environment plus `NEXT_PUBLIC_AGENTS_ENABLED=true` and `QUEUEORA_ACCEPTANCE_WEB_DIST=.next-agents`. The ordinary allowlist sets both of those to empty, so a parent shell cannot turn the shared suite on or move its output. `pnpm test:build` still deletes only `apps/web/.next`.

Feature-enabled commands, with `PLAYWRIGHT_BROWSERS_PATH` set to the local Playwright browsers directory:

```powershell
pnpm test:cs01:setup
pnpm test:agents:build
pnpm test:agents:e2e
pnpm test:cs01:teardown
```

The agents server is `next start` on `127.0.0.1:3011` only. It does not start the worker. Credentials stay the disposable fixture password. No Meta or paid AI request is part of the suite.

Feature build `WEB_BUILD_ID` `-o_I34GYvMuYkCQZrhzeH`. Injected env 0. Teardown exit 0.

`pnpm test:agents:e2e` passed 8 Playwright tests: 4 repeated authentication setup tests (already inside the ordinary 45, not counted again) and 4 feature tests. Those 4 cover the feature-enabled screen, owner and admin create/edit/enable/disable/delete, member read-only controls and direct POST/PATCH/DELETE 403 with the saved row unchanged, keyboard focus on Save, sole-member 403, and a second workspace 409 on the same channel. Each role check reads `member.role` and the member count for the active organization id. Display names are not used as role evidence. The Edit control stays available so a member can load the saved prompt; Save, Enable, Disable, and Delete stay disabled.

Seventeen screenshots were written under `test-results/la01a-r2-agents/` and are not committed: `admin-desktop-en-light.png`, plus owner and member, desktop 1280×720 and mobile 390×844, English and Bangla, light and dark. Before each capture the workspace select value and the membership role were checked. The system prompt was scrolled into view and its box sat inside the viewport on those sizes, so the reported last-line clipping is reachable by normal scrolling. No layout change was made. These captures are evidence. They are not visual goldens and are not a pixel-perfect design certification.

## LA-01A-R2.2

The acceptance output directory is `QUEUEORA_ACCEPTANCE_WEB_DIST=.next-agents`. `NEXT_PUBLIC_AGENTS_ENABLED=true` does not select that directory. A normal production build with the feature enabled keeps `.next`. Ordinary acceptance sets the flag and the dist selector to empty. Agents acceptance sets the flag to true and the selector to `.next-agents`. Both values are explicit in the build and server environments.

R2.2 cycle, parent shell started with `NEXT_PUBLIC_AGENTS_ENABLED=true` and `QUEUEORA_ACCEPTANCE_WEB_DIST=.next-agents`: unit/component 48 passed and 1 Windows file-symlink skip, integration 33, typecheck 0, ordinary build `gAAO6WBeDYxk_GkM5shuF` in `apps/web/.next`, E2E 45, visual 45, defects 7 passed and 1 failed (R23), security 5, injected env 0. The same shell then set only the parent flag to false and left the parent dist selector in place. Agents build `oLwxfFM0lz47ELTGsMvit` was written to `apps/web/.next-agents`, and the ordinary build id was still `gAAO6WBeDYxk_GkM5shuF`. Agents Playwright passed 8, including the 4 repeated authentication setup tests. The owner scenario now deletes through the Delete button after the member persisted-state checks, and PostgreSQL no longer has that row. Teardown exit 0. Combined non-duplicated executions: 171 + 4 feature tests = 175.

A separate Next config load with the feature flag true and no acceptance selector resolved `distDir` `.next`. A fresh load with the selector `.next-agents` and the feature flag false resolved `distDir` `.next-agents`. Outbound TCP guards and the disposable database and queue checks remain in the ordinary unit and integration runs.

## Owner acceptance

Accepted on `fix/la-01a-r2-agent-authorization` at `462811bc739eecd13847a08d66e4b39ff61194d6`. Preserved checkpoints: main baseline `0c2fd6c11020ff9f33cf42a163bac326c2a9d4ae`, R2 `7645de53209722edd63729838645736f516c1160`, R2.1 `b67fedb5f56f2562fd56893c27b96b736e08f41a`, R2.2 `462811bc739eecd13847a08d66e4b39ff61194d6`. Agent B independently verified authorization and the feature-enabled browser behavior, and reproduced 171 ordinary passing executions. Owner acceptance covers R2, R2.1, and R2.2 together.

Accepted regression: unit/component 48 passed and 1 Windows file-symlink skip; integration 33; ordinary E2E 45; ordinary visual 45; ordinary total 171; dedicated agents suite 8 passed, including 4 repeated authentication setup tests; combined non-duplicated total 175; security 5; defects 7 passed and 1 failed (R23); frozen installation passed; uncached typecheck and both sanitized builds passed; injected env 0; teardown passed. The R2.2 ordinary build is `gAAO6WBeDYxk_GkM5shuF` in `apps/web/.next`. The R2.2 agents build is `oLwxfFM0lz47ELTGsMvit` in `apps/web/.next-agents`. Earlier build ids remain recorded above and are not added again.

Inherited isolation evidence: a parent shell with `NEXT_PUBLIC_AGENTS_ENABLED=true` and `QUEUEORA_ACCEPTANCE_WEB_DIST=.next-agents` still produced an ordinary environment with both values empty, and the ordinary browser suite passed. The same shell then set only the parent flag to false. The agents build and browser suite still selected `.next-agents` and passed. A production Next config load with the feature enabled and no acceptance selector kept `distDir` `.next`.

Role evidence is the membership row for the active organization id, not the display name. The owner browser scenario deletes through the Delete button after the member persisted-state checks, and that PostgreSQL row is then absent.

Future Live Agent packages must run the ordinary acceptance lifecycle and these dedicated commands, with `PLAYWRIGHT_BROWSERS_PATH` set to the local Playwright browsers directory:

```powershell
pnpm test:cs01:setup
pnpm test:agents:build
pnpm test:agents:e2e
pnpm test:cs01:teardown
```

Those commands are a mandatory regression gate. They do not replace the ordinary 171, and the 4 repeated authentication setup tests are not counted twice.

Remaining limitations: channel locking is application-level, not database uniqueness. Direct SQL can bypass it. The final validation-to-provider-request race remains. Durable delivery protection remains LA-01B. R23, R24, R25, and the dependency gates remain open. There is no production live acceptance. There is no accessibility certification and no pixel-perfect design certification. The 17 role screenshots are evidence, not visual goldens.

## Not proven

The production incorrect answer was not reproduced. Tests use synthetic workspaces only. A failed media-byte path is unrelated. No production ids, tokens, or customer text are stored here.
