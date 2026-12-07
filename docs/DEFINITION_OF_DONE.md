# Definition of Done

A component package is done only when all of the following are true:

- The contract's in-scope items are implemented and the exclusions were not implemented.
- Design authority is cited, or the package is explicitly non-visual.
- Unit and component tests required by the contract were executed and the results are pasted from the run, not summarized from memory.
- Visual gates that apply have the evidence set in `docs/VISUAL_ACCEPTANCE_PROTOCOL.md`.
- Accessibility checks that apply were executed.
- Affected and full regression groups were executed, or the report states that those groups do not exist yet.
- No test was skipped to obtain a pass.
- Security notes in the contract were addressed or listed as blocked.
- The owner acceptance line is filled when the contract says owner acceptance is required.
- The handoff names the commit, files, commands, visual status, and how to resume.
- The session stopped. The next component was not started.

Done for a governance-only package is different: documents exist, application source and lockfiles are unchanged, and the handoff says stop.
