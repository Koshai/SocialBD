# FIX-01 caption-only composer

Submitted local correction for R22. Not owner-accepted. Not pushed.

Branch: `fix/fix-01-caption-only-composer` from `af042dd20324f71e6515b650f683ced2d080564a` (`origin/main` after pull request #9). Local `main` was not moved.

## Root cause

The composer sends JSON `null` for `mediaPath` and `mediaMimeType` when there is no image. `POST /api/posts` used `String(null)`, which is the text `"null"`. That nonempty path then failed SEC-02 image validation. The pre-fix characterization expected the alert `Invalid image. Upload again.` and no row. The three defect tests queried the database immediately after the click and found no row.

## Contract

`parsePostMediaFields` is shared by create and full edit.

- Omitted or JSON `null` media fields mean no media.
- Empty or whitespace-only strings become SQL null.
- A nonempty path still goes through `requireOwnedStoredImage`.
- Numbers, booleans, arrays, and objects are rejected.
- The literal strings `"null"` and `"undefined"` are rejected, not treated as absence.
- A path without a MIME type is rejected.
- A MIME type without a path is rejected.
- Caption-only posts store SQL null in both media columns.

Schedule-only PATCH still sends only `scheduledAt` and does not use this parser. Instagram still requires an image. An empty caption with no image stays invalid. Facebook and enabled LinkedIn caption-only posts stay valid. Member approval is unchanged.

## Evidence

The corrected owner draft, owner schedule, and member approval tests wait for the POST response, then check one row: organization, account, caption, status, null media columns, and the Dhaka schedule timestamp `2030-01-15T04:00:00.000Z`. Draft and pending approval must not leave a publish job. The scheduled characterization still expects a delayed job. Reload reads the saved caption.

The pre-fix baseline in this session compiled the parser before e2e because the edit landed during that run. Functional e2e was 3 failed and 34 passed for that reason, not a separate product regression. Defects stayed 4 failed and 4 passed because those tests still queried before the response finished. Security was 5 passed. Unit was 40 passed and 1 skipped. Integration was 9. Visual was 45.

A later pair still failed the owner draft test because it read the response body after navigation. That pair is not the submission evidence.

Two cycles after reading the response before navigation: unit 41 passed and 1 skipped, integration 9, typecheck 0 uncached, build 0 with injected env 0 and web ids `7QdWQ3hfV3T4Q2pskZTuR` and `8eGQO6kMdMqvdy7g_333d`, e2e 37, visual 45, defects 7 passed and 1 failed (R23), security 5 passed, teardown 0. All three R22 tests passed. R16 and R21 stayed green.

## Rollback

Restore the post routes, `post-media-fields.ts`, and the composer, member, and R22 tests from `af042dd`. No schema change.

## Limits

R23 is not fixed. FIX-02 is not included. No live publishing.
