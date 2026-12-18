# IMG-03-LIVE trial

The creative-image consumer starts only when `CREATIVE_GENERATION_ENABLED=true`, `CREATIVE_PROVIDER=gemini`, `CREATIVE_IMAGE_MODEL=gemini-nano-banana-2.1`, `CREATIVE_IMAGE_PROVIDER_BOUND=true`, and `GEMINI_API_KEY` is set. Otherwise confirmation is rejected and the consumer does not start. The provider URL is `https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent`.

Acceptance runs do not call that host. With `QUEUEORA_CS01=1`, the worker uses `GEMINI_IMAGE_STUB_URL` only when it is `http://127.0.0.1:3011/...`.

The owner trial budget is application-side: 5 jobs and 1,000,000 micro-USD ($1) on the disposable database only.

```sql
insert into creative_entitlement (organization_id, daily_job_limit, daily_micro_unit_limit, currency)
values ('cs01-org-a', 5, 1000000, 'USD')
on conflict (organization_id) do update
set daily_job_limit = 5, daily_micro_unit_limit = 1000000, currency = 'USD';
```

Run that against `127.0.0.1:5436` / `queueora_cs01` after `pnpm test:cs01:setup`. Do not point it at a production database.
