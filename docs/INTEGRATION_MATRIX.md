# Integration capability matrix

Capabilities below are what the code calls. M0A did not complete a live provider handshake.

| Provider | Capability in repo | Config | M0A state |
| --- | --- | --- | --- |
| Meta Facebook Login | Connect Pages, publish, insights | `META_APP_ID`, `META_APP_SECRET`, redirect, optional scope flags | Blocked for live calls. Code present |
| Meta webhooks | Verify token and signed `POST /api/meta/webhook` | `META_WEBHOOK_VERIFY_TOKEN`, app secret | Blocked. Not invoked |
| Instagram via Meta | Image publish using a public signed media URL | `META_OAUTH_INSTAGRAM`, `PUBLIC_MEDIA_BASE_URL` | Blocked. Localhost URLs are warned in the worker |
| LinkedIn | Organization connect and publish | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, API version default `202501` | Behind `NEXT_PUBLIC_LINKEDIN_ENABLED`. Blocked |
| OpenAI | Captions, ideas, agent replies | `OPENAI_API_KEY`, `OPENAI_MODEL` default `gpt-4o-mini` | Paid calls disabled during baseline |
| Resend | Invitation and verification email | `RESEND_API_KEY`, `EMAIL_FROM` | Not called. Dev can log links when unset |
| PostgreSQL 16 | System of record | `DATABASE_URL` | Disposable database migrated. Compose on 5434 not used |
| Valkey 8 / Redis protocol | BullMQ | `REDIS_URL` | Disposable listener on 6380. Compose on 6379 not used |
| Linode | Documented host | `DEPLOY-LINODE.md` | Not contacted |

Payments, SMS, and a Bangladesh billing gateway are not present in the package manifests.
