# LA-01A live agent tenant isolation and routing

Submitted locally from `4d8a2762c00accf5865c55610c985319bfe0d513`. Not accepted, not pushed, and not merged. CS-02 stays suspended.

## What changed

Webhook routing no longer picks the newest enabled agent and no longer falls back to an agent that does not handle the event. Zero matches stop. More than one handling match is `ambiguous_enabled_agents` and nothing is queued. Facebook events match only an active `facebook_page` row with that Page id. Instagram events match an active Instagram row by Instagram id, or by the stored `page:{id}` username marker. A shared access token is not used to swap a Page agent and an Instagram agent.

The worker rechecks the stored event, agent, and account before website lookup, reply generation, or delivery. Organization, account id, enabled state, active status, platform, provider identity, and the messenger or comment flag must agree. A stored agent id that fails those checks is not replaced with a different workspace. Skip reasons are short codes. Tokens, raw provider bodies, and conversation text are not written in those logs.

Enabling an agent still uses the existing membership check. Any active member of the organization may create, enable, disable, or delete an agent. This package does not add an owner or admin gate. The conflict check now includes another connection of the same Page or Instagram account in the same organization, and it locks the matching agent rows. Two concurrent first-time enables can still both commit because there is no cross-table uniqueness constraint. Routing then refuses the ambiguous set, so neither event is answered. A partial unique index for one enabled agent per platform and provider account id is proposed and not implemented.

Removing an association is not this package. Duplicate reply suppression is LA-01B and is not claimed.

## Role policy

Agent create, enable, disable, and delete remain available to any active member of the current organization. Owner and admin are not required. That policy is unchanged.

## Verification

One complete cycle after the type fix. The earlier cycle failed typecheck on an empty-array index and is not evidence. Unit 46 passed and 1 Windows file-symlink skip. Integration 12. Typecheck 0. Build `yXee4w3oROZX-BuMIxFED`. E2E 45. Visual 45. Defects 7 passed and 1 failed (R23). Security 5. Teardown 0. Injected env 0. Ordinary passing executions: 46 + 12 + 45 + 45 = 148. The previous 141 remain, plus 4 route checks and 3 routing integration tests.

## Not proven

The production incorrect answer was not reproduced. Tests use synthetic workspaces only. A failed media-byte path is unrelated. No production ids, tokens, or customer text are stored here.
