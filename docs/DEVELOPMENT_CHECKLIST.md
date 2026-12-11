# Development checklist

Check an item only when `docs/ACCEPTANCE.md` is satisfied. M0A does not check product features.

## M0 — Baseline and governance

### M0A — Discovery

- [x] Baseline commit recorded: `main` `b860ec05a8bf3d1517b7bc12eb2d15e4fca344c4`
- [x] Working tree had no uncommitted application changes at the start of M0A
- [x] Environment inventory recorded in `docs/SESSION_HANDOFF.md`
- [x] `pnpm install --frozen-lockfile` completed (already up to date, about 1.6s, exit 0)
- [x] `pnpm typecheck` exit 0, about 5.9s
- [x] `pnpm build` exit 0, about 58.4s
- [x] Lint failure recorded, not fixed
- [x] `pnpm test` recorded as missing
- [x] `pnpm audit` recorded, not remediated
- [x] Disposable database migration applied twice, exit 0 both times
- [x] Web and worker started against that database with provider calls disabled
- [x] Public pages and auth gate HTTP checks recorded
- [x] Governance files added
- [x] Private wiki created locally with no remote
- [ ] DokanSoft private wiki read (blocked: repository has no commits and no wiki files)
- [ ] Signed-in product walkthrough
- [ ] Production backup and restore evidence

### M0B — Component-first governance (process only)

- [x] Reference commit recorded: InventoryPOSLite `9dd44ddaf7fd93258855b80e158492d865386d8a`
- [x] Branch `governance/m0b-component-workflow` created at the M0A commit. Application source not edited
- [x] Component cycle, design authority, visual protocol, testing, regression, definition of done, session lifecycle, and templates written
- [x] UI inventory written without moving styles
- [x] Toolchain evaluated and not installed
- [x] Closure decisions D11–D17 recorded. One-pixel tolerance remains a proposed calibration (D13)
- [x] Component registry added with unverified rows only
- [x] No implementation package is active
- [ ] Owner names a Figma file before visual fidelity can pass
- [ ] Owner selects the first component package (not selected)

### CS-01 — Test foundation (not accepted)

- [x] Branch `feat/cs-01-test-foundation` from CS-00 `669297e`
- [x] Baseline lint, typecheck, build, and audit recorded before test dependencies
- [x] Vitest, Testing Library, Playwright, axe-core, and pixelmatch added as dev dependencies
- [x] `pnpm test` passed twice (9 tests) during CS-01A, then 12 tests in CS-01B-R1
- [x] `pnpm test:security` fails on the media prefix check and was not weakened
- [x] CS-01A local checkpoint `fbe854b` (not accepted, not pushed)
- [x] CS-01B local checkpoint `b3e0d16` (not accepted, not pushed)
- [x] CS-01B-R1 local checkpoint `0dcbe66` accepted as testing infrastructure only, after two independent cycles
- [x] CS-01C Ideas characterization accepted within `docs/CS-01C-IDEAS.md` only
- [x] CS-01D Create Post characterization accepted within `docs/CS-01D-COMPOSER.md` only
- [x] CS-01E visual characterization infrastructure accepted within `docs/CS-01E-VISUAL.md` only
- [x] CS-01 testing foundation accepted at `4b95b68` within verified scope only
- [x] SEC-01 accepted at `b416cdd` as partial dependency remediation only. Not complete dependency security, production security, deployment, visual design, or product acceptance. See `docs/SEC-01-DEPENDENCY-SECURITY.md`.
- [ ] SEC-01A proposed only. Better Auth compatibility and security. Production release gate. Not started. Advisories not patched.
- [ ] SEC-01B proposed only. Vitest and Tinypool. Not started. Advisories not patched.
- [x] SEC-02 accepted at `8ba2f70` as media containment and actual image validation, with the bounded limitations in `docs/SEC-02-MEDIA-SECURITY.md`. Not production security, deployment, product, Figma, or SEC-06 acceptance. R16 remediated.
- [x] SEC-03 accepted at `500cb94` as bounded tenant-relationship remediation. R21 remediated in application reads and writes. Not production security certification, structural database enforcement, deployment, or product acceptance. Three R22 failures and R23 remain. See `docs/SEC-03-TENANT-INTEGRITY.md`.
- [x] FIX-01 accepted at `b959b5d` as the R22 caption-only composer correction. Not production, deployment, complete composer, design, or live-provider acceptance. R23 remains. See `docs/FIX-01-CAPTION-ONLY-COMPOSER.md`.
- [x] FIX-02 accepted at `066462a`, including FIX-02-R1, as the bounded Ideas image-removal correction. Not complete Ideas, design, production security, or deployment acceptance. R23, R24, and R25 remain. See `docs/FIX-02-IDEAS-IMAGE-REMOVAL.md`.
- [x] LA-01A accepted at `257350e`, including `cbac2a0` and R1 `4d6a38f`, as application-level channel exclusivity. Not database uniqueness, duplicate-reply protection, or production live acceptance. R23, R24, R25, and dependency gates remain. LA-01B is not started. See `docs/LA-01A-AGENT-ROUTING.md`.
- [x] LA-01A-R2 accepted at `462811b`, including R2 `7645de5` and R2.1 `b67fedb`. Owner and admin may change Live Agents. Members are read-only. Ordinary total 171. Dedicated agents suite 8, combined non-duplicated total 175. Not database uniqueness, LA-01B, production live acceptance, or design certification. See `docs/LA-01A-AGENT-ROUTING.md`.
- [ ] CS-02 proposed only and suspended. Provider-independent foundation. Not started. No Creative Studio, provider, Brand Kit, image generation, or video generation.
- [ ] Screenshots of Ideas and Create Post
- [ ] Owner acceptance

### Later decisions (not started)

- [ ] Migration history mechanism
- [ ] Token encryption approach
- [ ] Publish idempotency approach
- [ ] Billing provider and entitlement list
- [ ] Whether critical dependency upgrades are in scope before feature work
