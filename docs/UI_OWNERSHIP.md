# UI ownership inventory

Read-only. No styles were moved.

## What exists

| Kind | Location | Notes |
| --- | --- | --- |
| Tokens | `packages/ui/src/styles/tokens.css` | `--sb-*` colors, radius, focus ring. Light, `.dark`, and `prefers-color-scheme`. Not tied to a Figma file |
| Tailwind bridge | `apps/web/src/app/globals.css` | Imports tokens, `@theme inline` maps `--color-*` and fonts. Scans `packages/ui` and `apps/web` |
| Fonts | `apps/web/src/app/layout.tsx` | Geist and Noto Sans Bengali from `next/font/google`. Bangla class `html.locale-bn` |
| Primitives | `packages/ui/src/components/primitives/button.tsx`, `card.tsx` | Tailwind classes on tokens. Button variants default, secondary, outline, ghost |
| Brand | `packages/ui/src/components/queueora-logo.tsx` | Shared logo |
| Feature UI | `apps/web/src/components/**` | 48 feature and shell components. They compose pages directly. Most do not import `Button` |
| Pages | `apps/web/src/app/**/page.tsx` | App Router. Pages own data loading |

There is one token file and one Tailwind entry. There is not a second design system, but primitives are thin and feature files carry most of the styling. That is the QueueOra form of the DokanSoft lesson: shared controls and page-local styling can drift if new buttons are invented beside `Button`.

## Proposed ownership (not a refactor)

| Layer | Owner | Rule |
| --- | --- | --- |
| Tokens | `packages/ui/src/styles/tokens.css` only | Change tokens only with a design revision |
| Primitives | `packages/ui/src/components/primitives` | One button, one field, one card. Feature code uses them |
| Composites | `packages/ui` when reused by two features, otherwise beside the feature until the second use | Do not copy a primitive's classes into a feature |
| Feature components | `apps/web/src/components/<feature>` | Domain behavior and layout for that feature |
| Pages | `apps/web/src/app` | Composition and data. No new visual rules |

Future migration, only after an approved package: move repeated class clusters into the existing primitive set. Do not create `packages/ui-v2` or a parallel Tailwind theme.
