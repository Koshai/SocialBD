# Component development standard

Permanent QueueOra cycle. A component is one bounded unit of behavior or UI: a primitive control, a composite control, a domain service, an integration adapter, or a feature-level component. It is not an application module and not a milestone.

## Cycle

1. The owner selects and approves one component or bounded work package.
2. Inspect the existing implementation and its dependencies. Do not assume a greenfield component.
3. Establish design and behavioral authority (`docs/DESIGN_AUTHORITY.md`).
4. Write measurable acceptance criteria in a component contract (`docs/templates/COMPONENT_CONTRACT.md`).
5. Define characterization tests for current behavior and regression tests for the change.
6. Implement in isolation. Do not edit unrelated screens.
7. Run unit and component tests.
8. Run visual and accessibility verification (`docs/VISUAL_ACCEPTANCE_PROTOCOL.md`).
9. Diagnose failures and correct them. Do not weaken tests.
10. Integrate into the real Next.js app.
11. Run affected integration and end-to-end tests.
12. Run the full regression set that exists. If that set is empty, say so. Do not claim full coverage.
13. Stop for owner acceptance when the contract requires it.
14. Record evidence in an acceptance report. Do not invent results.
15. Create a Git checkpoint only after the owner asks for the commit, or when the work package says the checkpoint is part of acceptance.
16. Update the handoff and the checklist.
17. Stop. Do not open the next component.

## States

Use `docs/SESSION_LIFECYCLE.md`: Dormant, Discovery, Scope approved, Implementation, Verification, Awaiting owner acceptance, Accepted, Blocked.

## Isolation

Isolation means the component can be rendered or invoked without the whole product journey. For UI, that is a future Storybook story or a Vitest render with explicit props. For a service, that is a test with a disposable database or a stubbed provider. Isolation does not replace the integrated page check.

## What this standard does not authorize

Installing Storybook, Vitest, Playwright, or image tools. Changing `packages/ui`, Tailwind, tokens, or feature components. Those need their own approved work package.
