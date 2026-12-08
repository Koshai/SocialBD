# CS-00 proposed architecture

Compatible with the current monorepo (D1). Proposed, not accepted.

## Shape

```
apps/web        HTTP: brief, confirm cost, status, preview, save, send to composer
packages/db     generation job, attempt, usage reservation, brand kit, media metadata
apps/worker     queues creative-image and creative-video (new names)
storage         existing organization directory; new MIME only when a package allows it
```

The web process enqueues work. It does not call the image or video provider during the request except to read a stored quote. Provider calls run in the worker.

## Interfaces

Image provider:

- Input: pinned model, prompt, size, quality, optional reference image bytes, idempotency key.
- Output: PNG or JPEG bytes, provider request id, usage tokens or billed units.
- No logo and no claim text in the prompt contract. Those are compositor inputs.

Video provider:

- Input: pinned model, prompt or still, duration, aspect, idempotency key.
- Output: provider job id immediately, then a clip file when the provider reports success.
- The worker stores the provider job id **before** waiting, so a timeout can reconcile instead of starting a second paid job.

Composition:

- Image: scene graph to SVG, render with Sharp, write PNG. Fixture fonts only in tests.
- Video: FFmpeg filter graph for scale, still motion, overlay PNG (logo and text rendered by Sharp), and optional audio. One command template per aspect, parameters from the storyboard row.

## Queues

| Queue | Concurrency proposal | Why separate |
| --- | --- | --- |
| `publish` | unchanged | Social side effects. Creative work must not use this name. |
| `meta-inbox` | unchanged | Agent replies. |
| `creative-image` | low (proposal: 2 per worker) | Paid stills. Short jobs. |
| `creative-video` | 1 | FFmpeg and provider polls can occupy CPU and wall time. |

Same Valkey and same `apps/worker` package. A later decision can split a process if video renders starve the publish loop. That split is still one codebase, not a new service.

## State

`creative_job` (names illustrative):

- `id`, `organization_id`, `kind` (`image` or `video`), `idempotency_key` unique per organization
- `state`: `draft`, `reserved`, `queued`, `running`, `provider_pending`, `composing`, `succeeded`, `failed`, `cancelled`
- `quote_minor_units`, `currency`, `reserved_at`, `settled_at`
- `provider`, `provider_model`, `provider_job_id`
- `input_json` (brief and asset ids, no tokens)
- `output_media_path` nullable
- `error_code` nullable

`creative_attempt`: one row per provider or render try, with started and finished timestamps, the provider id, and a short error. Retries insert an attempt. They do not allocate a second reservation unless the owner rules say a retry is billable.

Recovery:

- Unique idempotency key returns the existing job.
- Worker crash after reservation and before success leaves `reserved` or `provider_pending`. A sweeper, using the stored provider id, either attaches the finished file or releases the reservation. It does not submit a new provider call when a provider id already exists.
- Duplicate BullMQ delivery is safe because the job id is the creative job id and the state transition is conditional (`reserved` to `running` once).

## Media

Outputs use `saveOrganizationMedia` only when the MIME and size are allowed. Video bytes need a new allow-list and a larger cap inside VID-05, with the path still `{organizationId}/...`. Fixing R16 (prefix check) is a security package, not a silent change inside Creative Studio. Until that fix exists, new writers must reject paths that are not exactly one organization segment plus a file name.

## Alternatives rejected for this proposal

| Alternative | Why not now |
| --- | --- |
| New microservice or Python worker | Breaks D1. The Node worker can shell out to FFmpeg. |
| GPU host | Providers render video. Local work is Sharp and FFmpeg. |
| Remotion | New framework. SVG plus FFmpeg covers overlays. |
| Generate the finished ad in one model call | Logos, Bangla text, and prices would not be deterministic or faithful. |
| Store jobs only in BullMQ | A Redis flush would lose paid-attempt history. Postgres is the record. |
| Put video on the publish queue | Couples social retries to render cost and can double-post (R4). |

## Migrations

New SQL file under `packages/db/drizzle` when an implementation package is approved. Do not edit applied files. The missing migration history (R8, D5) stays a known gap.
