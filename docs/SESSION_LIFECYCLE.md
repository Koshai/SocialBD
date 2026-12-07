# Session lifecycle

## Start

1. Read `AGENTS.md`.
2. Read `AGENTS.local.md` if it exists.
3. Read the private wiki only for background. Repository `docs/` win when they disagree.
4. Read accepted decisions, `docs/SESSION_HANDOFF.md`, and `docs/RISK_REGISTER.md`.
5. Run `git status` and `git rev-parse HEAD`. Compare with the handoff commit.
6. Continue only the package named in the handoff. Do not pull an old backlog item forward. Do not upgrade dependencies.

## States

| State | Meaning |
| --- | --- |
| Dormant | No approved package. Do not code. |
| Discovery | Read-only inspection. |
| Scope approved | Contract exists and the owner approved that package. |
| Implementation | Code matches the contract. |
| Verification | Tests and visual checks are running. |
| Awaiting owner acceptance | Evidence is recorded. Do not start the next package. |
| Accepted | Owner acceptance is recorded and the checkpoint exists. |
| Blocked | A named gap stops the package. The tree is left buildable or the breakage is documented. |

## End

Write `docs/templates/SESSION_CLOSURE.md` into the handoff or a session note:

- Exact commit, or "uncommitted" plus the file list
- Commands, exit codes, and durations
- Visual acceptance status
- Unresolved issues
- Safe resume steps

The tree is either a coherent checkpoint or an explicit Blocked state. Do not leave a half-applied migration or a lockfile change from an unapproved upgrade.
