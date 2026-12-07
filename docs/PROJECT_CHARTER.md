# QueueOra project charter

## Product

QueueOra is a Bangladesh-first social media management and AI customer-engagement platform. The public product domain is https://queueora.com. The GitHub repository is https://github.com/Koshai/SocialBD. The npm package name remains `socialbd`.

## Purpose of this program

Modernize and harden the existing application. The program does not start from an empty repository and does not replace the stack unless an accepted decision says so.

## In scope

- A verified baseline of the current monorepo.
- Governance: agent rules, architecture notes, decisions, checklist, risks, and a private local wiki.
- Later milestones that close security, reliability, test, and commercial gaps on the current features.

## Out of scope for discovery

- Feature implementation, framework migration, production deployment, live posting, dependency upgrades, and refactors that are not required to document the baseline.

## Users and tenancy

A customer works inside a workspace (`organization`). Members have roles. Connected social accounts, posts, ideas, gallery files, and reply agents belong to that workspace.

## Success for M0A

M0A is complete when the baseline commit, environment, feature maturity, command results, risks, governance files, and a proposed roadmap are written down, and no application behavior has been changed to make the baseline pass.

## References kept as historical documents

- `README.md` — setup overview.
- `SocialBD.md` — earlier product notes.
- `DEPLOY-LINODE.md` — production hosting notes. Not re-verified in M0A.
- `docs/perf-audit.md` — performance notes. Not re-verified in M0A.
