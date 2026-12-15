# LIVE-FB-01 website, Page posts, and image context

Functional correction on `fix/live-fb01-business-knowledge` from `05cf8f9`. No production calls were made.

The reply still uses the Page website named by the Page profile. It now reads the homepage and up to four same-host pages whose paths match the question or a service, training, about, contact, or FAQ hint. Headings and contact lines are kept, including lines past the first part of a long homepage. Retrieval is bounded by page count, response size, and a 20 second overall timeout. Redirects must stay on that host. Private-network hosts are rejected. A URL in the customer message is not fetched.

Recent Page posts come from Meta `published_posts` with message, created time, permalink, and attachment image metadata. Posts published outside QueueOra are included and are not written into QueueOra post history. QueueOra's own published posts remain a labeled supplementary source. Up to two images are downloaded when the type and size are allowed. An image is tied to that post's caption and time. The reply instructions tell the model not to treat an older offer as current.

Retrieved text is marked as untrusted reference data. The instructions say not to invent hours, phone numbers, addresses, prices, or courses, and not to treat missing information as a definitive no.

Live provider validation was not run. Confirming the connected Page token can read `published_posts` and image URLs needs an owner-assisted production or sandbox Page. No paid model call was made. The tests inspect the request context that would be sent.

Regression on this branch: unit/component/visual utility 54 passed and 1 Windows file-symlink skip, integration 33, typecheck 0, ordinary build `1UTzOnKVTWQbdJO_mUjpz`, E2E 45, visual 45, defects 7 passed and 1 failed (R23), security 5, agents build `yw0alufIJWUlYAbC69lFV`, agents Playwright 8 passed. Ordinary total 177. Combined non-duplicated total 181. The previous accepted 175 did not include these six context tests. Injected env 0. Teardown 0. Frozen install reused the lockfile.

## LIVE-FB-01-R1

DNS answers are checked before a connection. A private or mixed address is rejected, and the socket uses the validated public address. Redirects are resolved again. HTML, Graph JSON, and images stop when their byte limit is reached during the read. Each attached image is labeled with its caption, publication time, and post. Page selection skips image and asset URLs and common question words such as "latest" and "post". Service lines from the page, including mobile application development, stay in the reference.

Preview only, from `apps/worker`, with the Page id, Page token, and saved prompt file set in the private shell. Do not paste those values into chat. The command does not start the worker, send Messenger messages, post comments, or write data.

```powershell
cd apps/worker
$env:LIVE_FB01_PAGE_ID = "<page id from the existing server configuration>"
$env:LIVE_FB01_PAGE_TOKEN = "<existing page token>"
$env:LIVE_FB01_PROMPT_FILE = "<path to the saved agent instructions>"
pnpm live-fb01:preview -- --retrieve
```

`--retrieve` prints website text, post dates, permalinks, image count, and retrieval time. It does not call OpenAI. `--generate` also prints model generation time and the token usage object, including cached input tokens when the provider returns them.

Paid previews of the nine Messenger questions require a separate explicit run. There are no retries. `OPENAI_API_KEY` and `OPENAI_MODEL` are read from the existing `.env` and are not printed.

```powershell
pnpm live-fb01:preview -- --generate
```

A public read of https://octeradigital.com/ showed mobile application development, a UX/UI course, Mirpur 1 Dhaka 1216, two phone numbers, and two email addresses. That snapshot did not contain operating hours or a price. AutoCAD Structural Detailing was not in the static homepage HTML. Confirm the three courses and AutoCAD with `--retrieve` before `--generate`.

Remaining limits: application-level channel locking, direct SQL bypass, the validation-to-provider race, and LA-01B are unchanged. R23, R24, R25, and the dependency gates remain open. This is not production live acceptance, accessibility certification, or pixel-perfect design certification. No paid preview was run in this correction.

R1 regression: unit/component 58 passed and 1 Windows file-symlink skip, integration 33, typecheck 0, ordinary build `d9lYxc_zw43wn9mavItY5`, E2E 45, visual 45, ordinary total 181, security 5, defects 7 passed and 1 failed (R23), agents build `KMWU1pmjym18HylTDx2iq`, agents Playwright 8 passed. Combined non-duplicated total 185. The four added context tests are the difference from 181. Teardown 0.

R2 selects website lines and posts for the question, keeps service-category lines for a general service question, and attaches images only when the question asks about a picture. Large images are fitted inside 1280 pixels and sent with detail high. Synthetic tests compare request payloads. They do not measure billed tokens or model answers. The owner preview command reports those from a real run.

R2 regression: unit/component 59 passed and 1 Windows file-symlink skip, integration 33, typecheck 0, ordinary build `CQh_xg0-00tRJRYiTDwe7`, E2E 45, visual 45, ordinary total 182, security 5, defects 7 passed and 1 failed (R23), agents build `0RQfqJCfeaGSnLr8fwmRt`, agents Playwright 8 passed. Combined non-duplicated total 186. One integration run timed out while resetting disposable services under load; the rerun passed 33. Teardown 0. No paid preview was run.

E2E and visual timing instability is separate from this correction. A loaded acceptance run can time out while resetting disposable services. The R2 rerun passed 45 E2E and 45 visual. The complete cumulative gate stays the check before PR acceptance.

R2.1 recognizes ordinary price questions in English and Bangla and keeps English price lines for those questions. Authenticated Graph reads stay on graph.facebook.com. A website redirect to another host is rejected before the next connection. Authorization and cookie headers are removed when a public image host changes. 192.0.2.0/24 is rejected with the other non-public ranges. Public IPv6 remains usable when it is the only address. Generate mode prints character counts instead of the full website text. The Linode launcher is `apps/worker/live-fb01-linode.ps1`. It copies the saved prompt to a temporary file and deletes that file afterward. It does not send Messenger messages or write to a database. No paid preview was run for R2.1. Focused verification: `tests/unit/live-fb01-context.test.ts` 11 passed, integration 33 passed after the disposable stack was started, typecheck 0. The 186-test cumulative gate was not rerun.

The owner-authorized R2.1 generate run completed 9 of 9 calls. Ordinary questions used no images. Measured input tokens were services 3345, Bangla services 2965, website pricing 2896, training 3346, contact 3528, latest post 1900, business hours 3453, and AutoCAD 3114. The promotional question used 42863 input tokens and 2 images and did not explain the offer. Totals were input 67410, output 437, and cached input 7296.

R2.2 keeps a priced promotional caption ahead of a newer reel, skips reel thumbnails, and does not attach an image when the caption already states the offer. A graphic is still attached, at detail high, when the caption does not state the offer. Course questions keep titles that follow a training heading on another page. `--only` limits a later preview to the training and promotional questions. No paid call was made for R2.2. The cumulative gate remains the check before PR acceptance.

R2.3 evidence, before the correction: generate mode did not record the request body. The training answer listed three courses and omitted Frontend Development at 3399 input tokens. The promotional answer used the correct post, 0 images, and 2296 input tokens, and omitted every package name and price. The prompt told the model not to present a bundle price as a standalone website quotation and did not tell it to list an advertised package price. Course selection kept short lines after a training heading, not after a services heading. The PowerShell wrapper sets error-action Stop around `pnpm`, and `pnpm` writes a warning to stderr. A blank `Question:` header before the first question is ignored by the Node launcher. These are the code-path findings. They are not a captured Linode request diff.

R2.3 lists every advertised training title that reaches the reference, including a short title under a services heading. A promotional question is told to state package names and prices, while a custom-website question is still told not to treat a package price as a standalone quotation. A newer unrelated priced post does not replace a promotional package caption. `--diagnose` prints the website context, captions, system instructions, user question, lines removed by filtering, request size, and image associations. It does not call the model. The Linux launcher is `pnpm live-fb01:linode`. No paid call was made for R2.3.

R2.4 leaves promotional selection unchanged. The R2.3 diagnostic already contained all four training titles, and the answer still omitted one, so the gap is presentation rather than retrieval. A training question now gets a short identified-offerings list, with source URLs and duplicate titles collapsed, placed before the website reference. The instruction says to enumerate that list and to prefer completeness over a 1–3 sentence limit. No paid call was made. One-question preview: `pnpm live-fb01:linode -- --generate --only "What training courses do you offer?"`.

R2.5 drops short-line extraction. Offerings come from headings inside a training section, from the heading under a training question, or from the list directly under a training heading. A description list that follows a paragraph is not included. A public read of the Octera pages produced five titles, including the four accepted offerings and the separate services-page course “UX/UI Design for Beginners to Advanced.” No paid call was made.
