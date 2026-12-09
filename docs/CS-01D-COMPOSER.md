# CS-01D Create Post characterization

Accepted as Create Post characterization inside the coverage recorded in this file. This is not visual acceptance, product acceptance, or production security acceptance. CS-01C is accepted only as Ideas characterization inside the coverage recorded in `docs/CS-01C-IDEAS.md`.

## Contract

Create Post is `apps/web/src/app/dashboard/composer/page.tsx`. It loads the active organization, optional `ideaId`, optional `postId`, connected accounts with LinkedIn removed, and the recent-post list. The form is `apps/web/src/components/composer/composer-form.tsx`. Preview is the complementary column in that form. Templates are `apps/web/src/lib/post-templates.ts` and `template-picker.tsx`.

Posts are stored by `packages/db/src/posts.ts` through `apps/web/src/app/api/posts/route.ts` and `apps/web/src/app/api/posts/[id]/route.ts`. Status values that exist in source are `draft`, `scheduled`, `pending_approval`, `rejected`, `publishing`, `published`, and `failed`. There is no persisted `approved` status. `approvePost` turns `pending_approval` into `scheduled` when the time is in the future and into `draft` otherwise, then `enqueuePublishPost` adds a BullMQ job on the `publish` queue. The worker is not started during CS-01D.

Editable statuses are `draft` and `scheduled`. Reschedule statuses are `scheduled` and `failed`. A material edit of an approved post cannot invalidate approval because approval does not leave a locked approved row.

## Verified behavior

- The owner composer lists one synthetic Facebook channel, `Fixture cs01-org-a`. An empty save is rejected in the browser with "Add a caption or an image."
- Template "Eid Mubarak" asks for confirmation. Dismiss keeps the caption and the schedule field. Accept replaces the caption and keeps the schedule field.
- Generate caption posts `{ brief, tone, language }` to `/api/ai/caption`. The acceptance preload answers `CS01-MODE:caption` with `CS01 caption fixture`. Empty, non-JSON, provider error, and an unrecognized brief stay in the form. The unit test checks that the provider payload contains the tone, `Language: bn`, and the brief. `apps/web/src/lib/openai-client.ts` has no `AbortSignal` or `setTimeout`.
- A PNG upload returns a workspace media path, renders `Upload preview`, is readable from `/api/media`, and is still present after reopening the draft. Replacing the file changes the preview URL. Remove, then Save changes, clears `media_path`. JPEG, PNG, GIF, and WebP are the allowed types. A text file is rejected in the browser as "Only image files can be dropped or selected." The same file posted to the upload route returns 400 "Only JPEG, PNG, GIF, and WebP images are supported." A file larger than 8 MB returns 400 "Image must be 8 MB or smaller."
- A workspace gallery idea opens with the idea body and the existing gallery file `cs01-org-a/cs01-fixture.png`. Saving the draft stores that same path. The idea title and body stay, the status becomes `ready`, and `promoted_post_id` is set. No published post is created.
- Another organization's post read is JSON 404. A full edit of that post is JSON 400 and the row is unchanged. A forged `organizationId` with the other organization's channel is JSON 404 and writes nothing. The other organization's media path is JSON 400 "Invalid image."
- Member approval through `/api/posts` with `submitForApproval: true` stores `pending_approval`. The owner approval route returns 200 and the row becomes `draft`, which can then be edited. Rejection stores `rejected`. A member approve call remains JSON 403. Approval email is not configured in the sanitized environment, and the route logs that failure without failing the HTTP request.
- Scheduling through the API with `2030-01-15T04:00:00.000Z` stores `scheduled` and that timestamp. The Playwright timezone is `Asia/Dhaka`, so 10:00 Dhaka is 04:00 UTC. A BullMQ key containing the post id exists. Rescheduling to the next day updates `scheduled_at`. The worker is not run, so the job is not published.

## Defects left in place

- The composer sends `mediaPath: null`. `POST /api/posts` uses `String(null)`, which is the text `null`, and then rejects the save with "Invalid image. Upload again." Caption-only Save draft, Schedule post, and Submit for approval do not persist. The same operations persist when the JSON omits `mediaPath`.
- R16 sibling media prefix and R21 foreign campaign remain failing security tests.

## Not characterized

Video upload, live social publishing, a running publish worker, cancellation of a scheduled job, starter-gallery copy versus workspace-gallery reference beyond the fixture path above, and the full visual matrix. Those remain outside CS-01D. Accessibility on the populated composer recorded serious or critical axe ids `color-contrast` and `label` on desktop English light 1280×720 and on mobile Bangla dark. The mobile project signs in again because the sign-out characterization revokes the shared owner session. At Pixel 5 the Create Post link is in the DOM and not visible. After a fresh mobile sign-in, `/dashboard/composer` returned to `http://127.0.0.1:3011/dashboard`. The mobile capture is that Bangla dark dashboard. Its serious axe id was `color-contrast`. Desktop English light 1280×720 recorded `color-contrast` and `label`. Screenshots under `test-results` are characterization captures, not Figma goldens.
