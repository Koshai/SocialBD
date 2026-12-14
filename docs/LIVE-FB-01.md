# LIVE-FB-01 website, Page posts, and image context

Functional correction on `fix/live-fb01-business-knowledge` from `05cf8f9`. No production calls were made.

The reply still uses the Page website named by the Page profile. It now reads the homepage and up to four same-host pages whose paths match the question or a service, training, about, contact, or FAQ hint. Headings and contact lines are kept, including lines past the first part of a long homepage. Retrieval is bounded by page count, response size, and a 20 second overall timeout. Redirects must stay on that host. Private-network hosts are rejected. A URL in the customer message is not fetched.

Recent Page posts come from Meta `published_posts` with message, created time, permalink, and attachment image metadata. Posts published outside QueueOra are included and are not written into QueueOra post history. QueueOra's own published posts remain a labeled supplementary source. Up to two images are downloaded when the type and size are allowed. An image is tied to that post's caption and time. The reply instructions tell the model not to treat an older offer as current.

Retrieved text is marked as untrusted reference data. The instructions say not to invent hours, phone numbers, addresses, prices, or courses, and not to treat missing information as a definitive no.

Live provider validation was not run. Confirming the connected Page token can read `published_posts` and image URLs needs an owner-assisted production or sandbox Page. No paid model call was made. The tests inspect the request context that would be sent.

Regression on this branch: unit/component/visual utility 54 passed and 1 Windows file-symlink skip, integration 33, typecheck 0, ordinary build `1UTzOnKVTWQbdJO_mUjpz`, E2E 45, visual 45, defects 7 passed and 1 failed (R23), security 5, agents build `yw0alufIJWUlYAbC69lFV`, agents Playwright 8 passed. Ordinary total 177. Combined non-duplicated total 181. The previous accepted 175 did not include these six context tests. Injected env 0. Teardown 0. Frozen install reused the lockfile.

Remaining limits: application-level channel locking, direct SQL bypass, the validation-to-provider race, and LA-01B are unchanged. R23, R24, R25, and the dependency gates remain open. This is not production live acceptance, accessibility certification, or pixel-perfect design certification.
