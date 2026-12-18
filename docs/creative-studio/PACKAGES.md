# CS-00 proposed work packages

None of these are approved. Dependencies are documentation order, not permission to start. One package at a time (D11). AI visual quality is a human gate with recorded samples, not an automated assertion. Automated tests use fixed fixtures. No paid AI and no live publish in any package's test plan.

Shared test rules when a package is later approved:

- Functional tests name inputs and expected rows or HTTP status.
- UI packages add a visual check only after a Figma node or an owner-approved baseline exists. Until then the visual gate is **blocked**, and the package does not pretend to pass it (D9, D12).
- Accessibility: keyboard and names for every new control.
- Integration: disposable Postgres and Valkey only (D2).
- Regression: rerun the new tests plus any suite that exists. Today that suite is empty (D14). Say so in the acceptance report.
- Registry ids below are proposals. Do not add them as accepted components.

## Dependency order

```
CS-01
  -> CS-02
       -> IMG-01 -> IMG-02 -> IMG-03 -> IMG-04 -> IMG-05 -> IMG-06
       -> VID-01 -> VID-02
                 -> VID-03 (optional provider; can follow VID-02)
                 -> VID-04 -> VID-05
VID-06 waits on VID-05 and on a security decision for R4, R10, and R16
```

IMG and VID can be sequenced by the owner after CS-02. They should not be built in parallel (D11) unless the owner writes an exception.

## CS-01 — Testing and visual verification foundation

- **Purpose:** A `pnpm test` command and a place for fixture images. No Creative Studio feature.
- **Existing code:** Root scripts have no test runner. D10 names Vitest, Testing Library, Playwright, axe-core, and pixelmatch as the preferred future tools. Storybook is preferred for UI isolation and stays uninstalled until a UI package needs it.
- **Scope:** Test runner, one disposable-database harness, one auth-gate example, fixture directory with generated solid-color PNGs (no customer art).
- **Exclusions:** Lint debt fixes beyond what the runner needs, dependency upgrades, Storybook, any `/creative` route.
- **Contract:** Command exits 0. A failing assertion fails the command. Fixtures are hashed in the report.
- **Visual:** Not applicable (no UI).
- **Security:** Tests must not read `.env` provider keys. Document the blank-key env.
- **Stop:** Owner acceptance of the harness. Do not open CS-02 in the same session.

## CS-02 — Generation job and usage foundation

- **Purpose:** Postgres job, attempt, and reservation records. Queues with a stub worker.
- **Depends:** CS-01.
- **Exclusions:** Provider calls, UI, Brand Kit, media MIME changes.
- **Contract:** Idempotency key returns one row. Reservation is transactional. A second delivery does not create a second attempt when state is already `running`. Crash fixture leaves `provider_pending` when a fake provider id was stored, and the sweeper does not submit again.
- **Tests:** Database tests on disposable Postgres. No visual gate.
- **Integration:** Worker process with Valkey and a stub handler.
- **Security:** Organization id required on every query in the new module. No route that skips membership.

## IMG-01 — Brand Kit

- **Purpose:** Organization logo, colors, default CTA, disclaimer, banned phrases.
- **Depends:** CS-01. Can sit beside CS-02 only if the owner approves one package; default is after CS-02 so uploads use the same media rules.
- **Contract:** Another organization's logo id returns 404. Logo file must pass the current image allow-list. Banned phrase list is data, not code.
- **Visual:** Blocked until Figma or an owner baseline for the settings form.
- **Accessibility:** Form labels, errors on the field, keyboard save.

## IMG-02 — Creative brief

- **Purpose:** Persist the image brief (product facts, audience, offer, CTA, language, format, style, asset ids).
- **Depends:** IMG-01, CS-02.
- **Contract:** English and Bangla stored as entered. Price and certification fields empty unless the user filled them. Brief belongs to one organization.
- **Visual:** Blocked on design authority.

## IMG-03 — Image generation adapter

- **Purpose:** Worker calls one pinned image model through the provider interface and stores bytes plus usage. The addendum default is `gemini-nano-banana-2.1`. GPT Image is the backup adapter, not a second product path.
- **Depends:** CS-02. Owner must name the model snapshot and accept the terms.
- **Exclusions:** Live calls in CI. Tests use a fixture PNG and a stub HTTP server.
- **Contract:** Retired model ids are rejected by the adapter. Missing key fails the job and releases a reservation that has no provider id. Usage tokens are stored.
- **Security:** Prompt logged only in the job input JSON, not stdout.

## IMG-04 — Image composition engine

- **Purpose:** SVG plus Sharp overlays logo, copy, and CTA on the scene.
- **Depends:** IMG-01. Can be tested without IMG-03 by using fixture scenes.
- **Designated scene input:** `docs/creative-studio/img-03-live-r1/generated-scene.jpg`, the IMG-03-LIVE-R1 photograph. IMG-04 is not started. Do not generate another image for this input.
- **Contract:** Given fixture scene, fixture logo, and fixture text, output PNG hash is stable. Bangla text uses the approved font file. Logo pixel block matches the fixture logo, not a regenerated drawing.
- **Visual:** Pixel hash of the fixture. That is a regression baseline only if the owner approves those hashes.

## IMG-05 — Image preview and revision

- **Purpose:** Preview, unpaid overlay edits, paid regenerate confirmation.
- **Depends:** IMG-02, IMG-04, CS-02. Provider optional via stub.
- **Contract:** Overlay edit does not insert a provider attempt. Regenerate requires a new confirmation and a new reservation.
- **Visual:** Blocked until frames exist. Accessibility: preview has a text alternative with the CTA.

## IMG-06 — Gallery and composer integration

- **Purpose:** Save PNG to the gallery and create a draft post.
- **Depends:** IMG-05, existing gallery and composer.
- **Contract:** Save writes a new file. Source product file is unchanged. Draft post is not `published`. No worker publish job is added by this action.
- **Integration:** Disposable database. Assert the publish queue has no job.

## VID-01 — Storyboard

- **Purpose:** Ordered shots, duration sum, aspect, copy, still ids.
- **Depends:** CS-02, IMG-01 for logo defaults.
- **Contract:** Total duration over the owner cap is rejected. Shot copy obeys the same "no invented claims" rule.

## VID-02 — Deterministic video rendering

- **Purpose:** FFmpeg render from a storyboard of stills and an overlay PNG.
- **Depends:** VID-01, IMG-04.
- **Exclusions:** Remotion, generative video.
- **Contract:** Fixture storyboard produces a file whose duration and a sampled frame hash match the approved fixture. FFmpeg missing fails with a clear error.
- **Note:** Installing or pinning an FFmpeg binary is part of this package's approval, not CS-00.

## VID-03 — Generative video adapter

- **Purpose:** One generative video adapter. The addendum default is `gemini-omni-1.2-flash`. Runway is the backup. FFmpeg animation does not use this package.
- **Depends:** CS-02. Overlays still go through VID-02.
- **Exclusions:** Sora. Veo 3.1 preview ids. CI calls to the network.
- **Contract:** Provider job id stored before poll. Stub provider. Timeout does not create a second submit.

## VID-04 — Video preview and export

- **Purpose:** Playback and download of the rendered file for members of the organization.
- **Depends:** VID-02 or VID-03 output path.
- **Contract:** Signed or cookie access is organization-scoped. File is not on the Instagram publish URL route.
- **Accessibility:** Controls have names. No autoplay with audio.

## VID-05 — Video library

- **Purpose:** List and retain rendered videos inside the workspace.
- **Depends:** VID-04, a schema decision for video rows, a raised size cap.
- **Contract:** Image gallery responses stay images. Video rows do not appear as composer images until VID-06.

## VID-06 — Social video publishing

- **Purpose:** Publish a library video to a named network the current adapters cannot serve.
- **Depends:** VID-05 and an accepted remediation or explicit waiver for R4, R5, R10, and R16. Re-validate Graph and LinkedIn versions before coding.
- **Contract:** Not written in detail until the owner picks networks (Reel, Story, LinkedIn video, Facebook video). Human approval remains required. Tests use fixtures and stub HTTP, never a live page.

## Open owner decisions

1. Approve CS-00 as the discovery record, and whether the next approval is CS-01.
2. Accept or reject the addendum default: image model `gemini-nano-banana-2.1`, with GPT Image only as a backup adapter. Set the maximum quote per still.
3. Accept or reject generative video on `gemini-omni-1.2-flash`, with Runway as backup. FFmpeg-only animation can ship without either.
4. Allowed formats, durations, and daily spend cap per workspace.
5. Whether generation is allowed before D7 billing exists, and who in the workspace may confirm spend.
6. Brand Kit: required or optional for the first image package.
7. Figma file key, or an explicit waiver that early UI ships without visual acceptance.
8. Fact sheet for any reference customer before their name, certifications, or products appear in prompts.
9. Licensed music source. Default is silent.
10. Whether R3, R12, and the publish idempotency items must be fixed before any production flag, even for image drafts.
11. Confirm public-repo wording. This folder omits private commercial terms and does not include their creative files.

## First package

**CS-01**, only after a new owner approval. This discovery session does not start it.
