# CS-00 UI preparation

Proposed flows. No visual implementation. Existing screens stay as they are.

## Design authority gaps

1. No approved Figma file key, node, or revision (D9, `docs/DESIGN_AUTHORITY.md`).
2. `packages/ui/src/styles/tokens.css` is the live palette (teal `#0d9488`, coral `#f97316`, stone background, slate text, 0.75rem radius) and is **not** a certified system.
3. Fonts in the app shell are Geist and Noto Sans Bengali. A Brand Kit font for burned-in ad text is not chosen. Tests cannot hash a font file until the owner supplies one.
4. No golden screenshots. App screenshots are not design sources.
5. Light and dark tokens exist. Ad exports are a separate canvas. Dark theme must not recolor a customer's brand kit.
6. English and Bangla UI strings exist for the dashboard. Creative Studio strings do not.
7. D13's one-pixel tolerance is a proposed calibration, not a measurement.

Until those gaps close, a UI package can be specified and reviewed as a proposal. It cannot be marked visually accepted.

## Figma authoring plan (when the owner opens a file)

1. Owner creates or designates one QueueOra file and records the file key in a decision.
2. First page: tokens mapped from `tokens.css` plus the type ramp already used in dashboard nav. Label the page "implementation facts" until the owner certifies it.
3. Second page: Creative Studio only. One frame per row below, desktop and a 390px-wide mobile frame, light theme first.
4. Include empty, loading, quoted, running, failed, and succeeded for generation. Include focus order.
5. Export PNG references from Figma for the visual protocol. Do not crop product photos from SN Exim into the file until the owner supplies rights.
6. Component contract then cites file key, node id, and version.

## Component inventory (proposed)

| Proposed id | Surface | Existing pieces to lean on |
| --- | --- | --- |
| cs-entry | Dashboard nav destination | `sidebar-nav.tsx`, `dashboard-nav` strings, `ui-card` |
| cs-brand-kit | Logo, colors, default CTA, banned phrases | `workspace-settings.tsx` patterns, `ui-button` |
| cs-image-brief | Product, audience, offer, CTA, language | Caption tone and language from the composer AI controls |
| cs-asset-picker | Product and reference stills | `idea-gallery-picker.tsx` selection behavior, image accept list |
| cs-format | 1:1, 4:5, 9:16, 1.91:1 | New. Preview frame only |
| cs-style | Scene style presets the owner approves | New. Not a restyle of the app |
| cs-cost-confirm | Quote, balance, confirm | `plan-usage-card.tsx` is the closest pattern |
| cs-progress | Queued, running, failed, retry | New |
| cs-image-preview | Scene with overlay | `post-preview.tsx` is a social chrome preview, not this canvas |
| cs-overlay-adjust | Move copy, swap CTA, swap logo | Local only; unpaid |
| cs-storyboard | Ordered shots | New |
| cs-video-settings | Duration, ratio, narration, music | New |
| cs-video-preview | Playback of the rendered file | New. Do not autoplay with sound |
| cs-history | Job list for the organization | `post-history-panel.tsx` is the list pattern |
| cs-save | Write gallery image | Gallery API |
| cs-to-composer | Draft handoff | `composer-form.tsx` |

## Flow

1. Member opens Creative Studio from the dashboard.
2. Brand Kit is required before a branded export. The user can still draft an unbranded scene.
3. Image: brief, optional product photo, format, style, then a cost confirmation.
4. Progress view polls the job. Failure shows the error code and whether the reservation was released.
5. Preview. Overlay edits do not call a provider. "Regenerate scene" returns to cost confirmation.
6. Save to gallery and, separately, send the still to the composer as a draft.
7. Video: storyboard from stills or prompts, settings, cost confirmation if a provider clip is included, otherwise a local render confirmation with zero provider quote.
8. Preview, download, save to the library. Publishing stays a composer action and is unavailable for video until VID-06.

Accessibility for each later UI package: keyboard reach, visible focus using `--sb-focus-ring`, names on icon buttons, contrast against the **ad canvas** as well as the app chrome, and Bangla line wrapping that does not clip the CTA.
