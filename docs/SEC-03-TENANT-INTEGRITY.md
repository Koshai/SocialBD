# SEC-03 tenant relationship integrity

Owner-accepted as bounded tenant-relationship remediation at `500cb94`. This is not production security certification, complete tenant isolation, database structural enforcement, deployment acceptance, or product acceptance.

Branch: `fix/sec-03-tenant-integrity` from merged main `c9c8f6c7b0e3ca313443f1dd20923b94f3bea554` (pull request #8). Local `main` was not reset.

## Original defect

R21: `createContentIdea` stored a campaign id without checking that the campaign belonged to the idea's organization. The security test failed because the returned idea kept the foreign id. The same gap existed on update. Reads joined campaign, workspace gallery, and tags by id only, so a historical foreign row could return another workspace's name, media path, or tag. `getPostForPublish` could load another organization's connected-account token when the post row pointed at that account. Promotion did not require the post to belong to the idea's organization.

## Relationship inventory

| Relationship | Owner | Referenced row | Identifier source | Previous write check | Previous read |
| --- | --- | --- | --- | --- | --- |
| Idea campaign | idea organization | campaign | client or stored id | none in the repository | join on id |
| Idea workspace gallery | idea organization | workspace gallery image | client or stored id | HTTP parser only | join on id |
| Idea tag | idea organization | content tag | tag names, or a stored link | tags created in the idea organization | join on tag id |
| Idea promoted post | idea organization | post | post created in the same request, or a stored id | idea organization only | raw id |
| Post connected account | post organization | connected account | client or stored id | some HTTP routes | join on id, including the access token |

HTTP routes take the organization from the session. They do not trust `organizationId` in the JSON body. Database foreign keys point at the target primary key and do not include the organization. Reply-agent account joins were not changed. No production data was read.

## Write and read behavior

Campaign, workspace gallery, and connected-account writes require a row with the same organization. A missing or foreign id throws `That relationship is not available.` Creation without a campaign, explicit `campaignId: null`, and a PATCH that omits `campaignId` stay valid. Starter gallery ids are still plain catalog ids.

Reads join campaign and workspace gallery on both id and organization. The returned campaign id, campaign name, gallery id, and gallery media fields are null when that join misses. Tags are loaded only when the tag organization matches the idea. A promoted post id is returned only when that post's organization matches. Post lists, detail, calendar, approvals, notifications, analytics, and publish retrieval join the connected account on both id and the post's organization. `listDueScheduledPostIds` uses the same join, so a mismatched account is not selected for the worker. `getPostForPublish` returns null in that case, and the worker does not call a provider.

## Transactions

Campaign and gallery checks use `SELECT … FOR UPDATE` inside the same transaction as the idea insert or update. Tag replacement runs in that transaction. Connected-account checks use `SELECT … FOR UPDATE` inside the create and edit transactions. A rejected campaign or gallery update throws before the idea update, so title, body, tags, and `updated_at` stay unchanged. Queue enqueue happens only after a successful post write in the existing routes. This package does not add a queue write on the rejected path.

The supported writer model is the application transaction above. It does not stop a database session outside the application from changing a row after the lock is released. Duplicate-post account checks lock the account and then insert on the pool connection, so that one path is still check-then-write. Campaign organization is not reassigned by this application. No row lock covers a campaign delete that races an insert from another process after this transaction commits.

## Historical rows

Inconsistent disposable rows are not rewritten. The customer's idea title and body stay readable. Foreign campaign, gallery, tag, promoted-post, and account metadata are not returned. Filtering by a foreign campaign id or tag id returns no match. An authorized update may set a same-organization campaign or clear the campaign. Setting a foreign gallery or campaign is rejected.

Diagnostic SQL, for the disposable database only:

```sql
select i.id from content_idea i
join campaign c on c.id = i.campaign_id
where c.organization_id <> i.organization_id;

select i.id from content_idea i
join workspace_gallery_image g on g.id = i.workspace_gallery_id
where g.organization_id <> i.organization_id;

select i.id from content_idea i
join content_idea_tag it on it.idea_id = i.id
join content_tag t on t.id = it.tag_id
where t.organization_id <> i.organization_id;

select i.id from content_idea i
join post p on p.id = i.promoted_post_id
where p.organization_id <> i.organization_id;

select p.id from post p
join connected_account a on a.id = p.connected_account_id
where a.organization_id <> p.organization_id;
```

Proposed repair, not performed: stop writers, review each row, then either null the foreign reference or replace it with an id the operator confirms belongs to the same organization. Do not copy names or tokens across workspaces. A later migration can add a unique `(id, organization_id)` on the parent and a composite foreign key on `(referenced_id, organization_id)`. Existing bad rows must be cleared first or the migration will fail. Nullable campaigns, galleries, and promoted posts should stay nullable. Connected accounts are already required on posts. Deletion today is `ON DELETE SET NULL` for the optional idea links and `ON DELETE CASCADE` for the post account. No schema change, trigger, or row-level security is in this package.

## Queries

On the disposable database, the idea list plan was an index scan of `content_idea_org_status_idx` for `organization_id = 'cs01-org-a'`. The added joins are equality predicates on the existing primary keys plus organization. No new index was created. A future composite index on `(organization_id, campaign_id)` and `(organization_id, connected_account_id)` would only matter after a measured sequential scan. Tag loading stays one query for the returned idea ids.

## Tests

`tests/security/idea-campaign-tenant.test.ts` now requires the foreign create to throw and to persist no idea. It also covers update rejection, unchanged title and campaign, hidden historical campaign fields, and a foreign filter. `tests/security/tenant-integrity.test.ts` covers gallery, tag, promoted post, connected account, and `getPostForPublish`. `tests/e2e/tenant-integrity.spec.ts` covers same-workspace assign and remove, a forged `organizationId`, and a foreign campaign update. R16 stays in `tests/security/media-prefix.test.ts`.

## Rollback

Restore `packages/db/src/content-ideas.ts`, `content-tags.ts`, `posts.ts`, `analytics.ts`, and the new tests from `c9c8f6c`. No database rollback. Historical rows are unchanged.

## Limits

R22 and R23 are not fixed. Reply-agent joins were not changed. Production capacity and production repair were not done. A green security suite is not production security certification. The Windows file-symlink skip remains an SEC-02 skip.

## Owner acceptance

Independent verification at `500cb9420506a90d0196b817c196e06746b6ea84`, parent `c9c8f6c7b0e3ca313443f1dd20923b94f3bea554`. Frozen-lockfile installation passed. Unit: 40 passed and 1 Windows file-symlink skip. Integration: 9 passed. Functional E2E: 37 passed. Dedicated visual: 45 passed. Ordinary passing executions: 131. Security: 5 passed, exit 0. Known defects: 4 passed and 4 failed. Uncached typecheck passed. Fresh Next.js 16.4.5 production build passed. Independent `WEB_BUILD_ID`: `Wm1XrI74sakTCuhWryBun`. Injected environment count: 0. Disposable resource cleanup passed. R16 and R21 passed. The three R22 assertions and R23 remain failing. The green security suite is not complete production security.

Same-organization campaign, gallery, and account checks use the transaction client and `SELECT FOR UPDATE`. Tag replacement uses that same client. No composite foreign keys or other structural tenant enforcement were implemented. A later migration can add a unique `(id, organization_id)` on the parent and a composite foreign key on `(referenced_id, organization_id)` only after existing mismatched rows are cleared. Nullable campaigns, galleries, and promoted posts stay nullable. Connected accounts stay required on posts. Deletion today is `ON DELETE SET NULL` for the optional idea links and `ON DELETE CASCADE` for the post account. Direct database writers can still introduce inconsistent relationships. `duplicatePosts` remains check-then-insert. Historical invalid relationships are hidden from the scoped reads and are not automatically repaired. Publishing retrieval and due-post discovery exclude a mismatched connected account. Reply-agent joins still match accounts by id only. That finding needs a separate remediation before production Live Agent operation. The new authenticated test did not independently exercise Member A or multi-workspace switching. The five diagnostic SQL statements were reviewed and were not executed as a separate client. No production data was accessed or repaired. SEC-02 limitations remain, including the Windows file-symlink skip. The dependency audit remains 14 unique advisories and 17 module records, and those release gates stay open. No Figma reference is approved.

FIX-01 is the next proposed package and is not started. SEC-01A, SEC-01B, SEC-04, SEC-05, SEC-06, FIX-02, CS-02, and Creative Studio implementation are not started.

## Verification

An earlier cycle in the same session failed typecheck on transaction casts and then ran e2e against the previous web build. It is not acceptance evidence.

Two later cycles, each with `pnpm install --frozen-lockfile`, matched: setup 0, unit 40 passed and 1 skipped, integration 9, typecheck 0 uncached, build 0 with injected env 0, e2e 37, visual 45, defects 4 failed and 4 passed, security 5 passed (exit 0), teardown 0. Web build ids were `eyDeKAYgPgSaUWB66t9ZV` and `AesrVumIeSvWM3S1pBwQY`. R16 and R21 passed. The three R22 assertions and R23 stayed failed.
