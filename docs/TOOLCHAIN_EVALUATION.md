# Toolchain evaluation

Investigation only. Nothing in this list was installed. Versions observed in QueueOra: Next.js 16.2.6, React 19.2.4, TypeScript 5.8.3, Node 22.17.1, pnpm 11.1.2, Turbo 2.5.4 (lock resolved turbo 2.9.14 during M0A).

Official sources checked on 2026-12-01:

- Storybook 10.3 release notes state Next.js 16.2 support. Storybook's Next.js with Vite guide recommends `@storybook/nextjs-vite` over the Webpack framework. React 19 support has been in Storybook's React and Next integrations since the 8.5 / 10 line. A known Webpack production-build failure (`memo is not defined`) is a reason to prefer the Vite framework if Storybook is authorized later. Storybook is not required for non-UI components.
- Vitest runs on Vite and is the runner Storybook's Vitest addon expects. It fits unit and component tests without a paid service.
- React Testing Library supports React 19 in current 16.x releases and pairs with Vitest.
- Playwright is already the browser runner DokanSoft uses, and it drives Chromium against a local Next server. M0A confirmed the Playwright CLI can be fetched; it is not a project dependency and browsers were not installed.
- axe-core and `@axe-core/playwright` are open source and run locally.
- pixelmatch is the open-source comparator equivalent to DokanSoft's `tools/visual_compare.py` (PIL). Geometry measurement stays a separate assertion. Aggregate pixel percent is not the pass rule.
- Figma MCP can export a frame when the owner provides a file key and node. Exports must be saved with hashes. A rate limit or a missing file is a blocker, not a prompt to redraw.
- GitHub Actions can run the same `pnpm` scripts later. Local scripts stay the source of truth so a paid CI minute quota is never mandatory.
- Disposable Postgres 16 and Valkey 8 already match `docker-compose.yml`. M0A proved that pattern on ports 5435 and 6380.

## Smallest practical set, when a package authorizes it

1. Vitest and React Testing Library in the package under test.
2. Playwright plus axe-core for page and accessibility gates.
3. pixelmatch for diff images, with geometry assertions written in the test.
4. Storybook (`@storybook/nextjs-vite`, Storybook 10.3 or newer) only when the package is a visual component that must render outside the app shell.
5. Docker Compose for database and queue integration.

Do not add a second component library. Do not add a paid visual-review host.
