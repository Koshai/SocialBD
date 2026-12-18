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

## IMG-03-LIVE-R1

Recorded from the isolated pilot database `queueora_img03_pilot` on `127.0.0.1:5437`. The pilot volume, the uploaded product photograph, and the generated scene were left in place. No second generation was requested.

| Field | Value |
| --- | --- |
| Job | `736bbc4d-59ee-4a4e-91d0-0df1570e359c` |
| Organization | `cs01-org-a` |
| Brief | `2bbaebf4-a177-4fdc-b964-f88f4d259716`, product name Mustard-flower honey |
| State | `succeeded` |
| Provider | `gemini`, model `gemini-nano-banana-2.1` |
| Provider job id | `Tl8la7yvB43ExdIP_c7aoAU` |
| Attempt | `4a2d21f5-41f2-474c-9017-8b85c71bd9ee`, outcome `succeeded` |
| Estimated cost | 35100 micro-USD, `$0.0351` |
| Actual cost | 38595 micro-USD, `$0.038595` |
| Reservation | `75f33a80-2be3-45fb-8378-a850f42910e6`, status `settled` |
| Usage | 95 input tokens, 1120 output tokens |
| Scene | `584b9749-c3b2-40f8-9878-0c0f67fcc82d`, JPEG, 1024×1024, aspect `1:1`, crop `native` |
| Product image id in the generation request | none. `input_json.productGalleryImageId` is null, and the brief `product_gallery_image_id` is empty |
| Reference image id | none |

The workspace still has gallery image `29b98172-fc67-4bca-8c12-511f59c27390` at `cs01-org-a/dcff3781-e741-4627-9ae1-fe81474d708f.jpg`. It was not attached to the brief and was not sent in the generation request.

The generated photograph remains at `storage/queueora-img03-pilot-media/cs01-org-a/54d1927d-524f-421d-8a3e-cef5dec73042.jpg`. SHA-256 `54C674EDEF6EB11BE2F54336C6D6568157D50C60CC4F8933214E0CF1C26B0F66`, 758417 bytes. The same bytes are copied to `docs/creative-studio/img-03-live-r1/generated-scene.jpg`. That copy is the designated scene input for IMG-04. IMG-04 is not started.
