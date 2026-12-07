# Unresolved M0A backlog

Preserved from M0A. Not authorized for implementation. Production was not contacted.

Dormant development status does not mean an existing production deployment is secure. D16 asks the owner to authorize a separate maintenance package before any remediation. The items to decide first are critical advisories in `next` and `better-auth`, plaintext OAuth tokens, and publish-then-mark double-post behavior. Credential-shaped local values were not printed or checked against any service.

| Item | Class | Source |
| --- | --- | --- |
| `pnpm audit`: 8 critical, 36 high, including `next`, `better-auth`, `shell-quote`, `cross-spawn` | Security maintenance | `docs/RISK_REGISTER.md` R12 |
| OAuth tokens stored as plaintext `text` | Security | R3 |
| Publish-then-mark can double-post | Reliability | R4, R5, R6 |
| SQL replay has no migration history | Reliability | R8 |
| No automated tests | Engineering | Feature inventory |
| Lint is red (db scripts, web React hook rules, worker env warnings) | Engineering | M0A command log |
| Webhook signature and dedup untested at runtime | Security verification | R7 |
| Plan limits are an environment or metadata cap, not billing | Product gap | R11 |
| Credential-shaped values in gitignored local env example | Owner action: rotate if they were real | R13 |
| Production backup and restore not evidenced | Operations | R14 |
| Tenant isolation not proven by tests | Security verification | R1 |
| AI agent safeguards not reviewed end to end | Security verification | R9 |

The roadmap file remains a reference list. It does not start work.
