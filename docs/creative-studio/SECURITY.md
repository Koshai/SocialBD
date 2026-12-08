# CS-00 security, usage, and production blockers

Discovery only. No remediation in this package (D16).

## Requirements for a later implementation

| Topic | Requirement |
| --- | --- |
| Authorization | Server-side `requireActiveOrganization` plus membership. Asset ids are loaded with `organization_id` in the query. |
| Ownership and paths | Media reads and writes stay under that organization prefix. Reject `..` and any path that is not a single relative segment under the organization id. Do not treat R16 as fixed. |
| File validation | Sniff bytes (Sharp for images; a later probe for video). Do not trust the browser MIME. Enforce size before writing. |
| Moderation | Text brief and provider output pass a moderation step before the file is shown to other members. Record the provider's moderation result. Violence, sexual content, and political persuasion are out of the first product unless the owner adds categories. |
| Credentials | Provider keys only in the server environment. Never in gallery metadata, prompts stored for display, or client bundles. |
| Quotas | Per-organization caps on jobs per day and reserved spend. Enforced before enqueue. `plan-limits.ts` does not do this today. |
| Cost | Show the quote. Reserve the quote in the same database transaction as the state change to `reserved`. Settle to actual usage on success. Release the reservation on a confirmed failure with no provider id. If a provider id exists, reconcile before releasing. |
| Idempotency | Client key required on confirm. Unique with organization id. |
| Timeouts | Store provider id, then poll. Timeout moves to `provider_pending`, not straight to a second submit. |
| Rate limiting | Per user and per organization on confirm. Separate from the publish route. |
| Storage | Count bytes per organization. Reject saves over the cap. Retention: drafts expire; saved gallery items follow the workspace until a retention decision exists. |
| Provenance | Each output stores provider, model, job id, input asset ids, and whether a human edited the overlay. Commercial use requires the owner-accepted provider terms. Google video is expected to carry SynthID. The UI must not offer a "remove watermark" control. |
| Misleading claims | Certifications, origin country, prices, MOQs, and medical or food claims render only from structured fields the user typed. The model cannot add them. The SN Exim site itself conflicts on country and certification names; that copy is not an approved fact sheet. |
| Audit | Attempts and state changes are rows. They are not application logs of prompts pasted into stdout. |
| Publishing | Save and download do not publish. Composer handoff creates a draft. Existing approval remains the gate. Video publish stays disabled until VID-06. |

## M0A risks that block production of this feature

| ID | Why it blocks Creative Studio in production |
| --- | --- |
| R1 | No cross-tenant test. A generation route could leak assets. |
| R2 | Role differences (who may spend money or publish) are untested. |
| R3 | Plaintext OAuth tokens. Unrelated to image bytes, but the same production bar (D16) names this as a first remediation item. |
| R4, R5, R6 | Publish can double-post and can lose the gap between database and queue. VID-06 must not ship on that path. Generation has the same shape unless the new job table is the source of truth. |
| R9 | Agent prompt-injection review was not finished. Creative prompts are a second untrusted-text path. |
| R10 | Signed media URLs authorize by HMAC and then read a path. A generated file must not become world-readable by default. |
| R11, D7 | No real entitlement ledger. Paid generation without a reservation can run unbounded. |
| R12 | Critical dependency advisories were open on 2026-12-01, including `next` and `better-auth`. Not re-audited in CS-00 and not upgraded. |
| R16 | Media root prefix check can confuse sibling directories. New writers must use a stricter join until a maintenance package fixes the helper. |

R14 (backups) remains a deployment hypothesis. This session did not contact production.

## Explicit non-goals

This document does not authorize fixes for the rows above. A maintenance package stays separate from CS-01.
