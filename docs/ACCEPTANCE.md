# Acceptance methodology

Adapted from a milestone checklist style used on other local projects. QueueOra does not inherit desktop installer, Flyway, or Java constraints.

## Rules

1. A checklist box is checked only when the behavior exists in this repo and a command, test, or recorded manual session shows it.
2. Reading code supports "implemented, unverified." It does not support "accepted."
3. Record the command, exit code, duration, and whether the database was disposable.
4. Live social publishing, messaging, payment, and paid AI are off unless the milestone names a non-production target.
5. Do not reset shared Docker volumes to make a check pass.
6. A red lint or audit stays red in the handoff. Do not hide it.

## Evidence that counts

- `pnpm` script output with exit code.
- SQL against a database created for the check.
- HTTP status from a server bound to loopback with provider credentials blanked.
- A future automated test that fails if the behavior regresses.

## Evidence that does not count

- A production screenshot from another day.
- A green typecheck used as a proxy for a workflow.
- An unchecked box carried forward from an older note.
