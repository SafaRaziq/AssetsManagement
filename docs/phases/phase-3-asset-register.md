# Phase 3 — Asset register

The asset register is the heart of the system: every item the company owns, with its
category, department, location, status, purchase and warranty data, a photo, and the extra
fields of its category (e.g. a plate number for vehicles).

## What was built
| Feature | Where |
|---|---|
| Asset list with search, filters (status, category, department, location) and pages of 20 | `app/(app)/assets/page.tsx` |
| Create an asset | `app/(app)/assets/new/page.tsx` |
| Asset detail page (photo, details, custom fields, who created/changed it) | `app/(app)/assets/[id]/page.tsx` |
| Edit an asset (incl. replace/remove photo) | `app/(app)/assets/[id]/edit/page.tsx` |
| Save / delete Server Actions (incl. photo upload) | `app/(app)/assets/actions.ts` |
| The form (custom fields follow the chosen category) | `components/assets/asset-form.tsx` |
| Coloured status label | `components/assets/status-badge.tsx` |
| Validation (standard fields, photo, custom fields) | `lib/validations/asset.ts` |
| Constants and formatting (statuses, money, dates) | `lib/assets.ts` |
| Server helpers (dropdown data, signed photo URLs) | `lib/asset-pages.ts` |
| Table, tag trigger, RLS, storage bucket + policies | `supabase/migrations/20261207090000_phase3_assets.sql` (+ fix `…091500_…`) |
| Security tests (34 checks) | `supabase/tests/database/03_assets_rls.test.sql` |
| Demo data: 10 assets of 5 types | `supabase/seed.sql` (Phase 3 section) |

Who can do what:
| | Owner | Admin | Asset Manager | Staff |
|---|:-:|:-:|:-:|:-:|
| See all assets | ✔ | ✔ | ✔ | only assets assigned to them ("My assets") |
| Create / edit assets, upload photos | ✔ | ✔ | ✔ | |
| Delete an asset record (mistakes only) | ✔ | ✔ | | |

## Key ideas to explain in the presentation
- **Asset tags are made by the database.** The trigger `generate_asset_tag` takes the
  organization's prefix and counter (`AST` + `00001`) and adds 1 to the counter in the same
  statement. `UPDATE … RETURNING` locks the organization row, so two people saving at the same
  moment can never get the same tag. Users have no privilege to write `asset_tag` at all.
- **Custom fields are JSON.** The values are stored in one `custom_fields` column
  (`{"plate_number": "WXY 1234"}`). The definitions (Phase 2) say which keys exist, their type
  and whether they're required; `parseCustomFields` checks the form against the definitions it
  loads **from the database**, not from the browser.
- **Photos are private.** They are in the Storage bucket `asset-files` at
  `{organization id}/{asset id}/photo-….jpg`. Storage has its own RLS policies: you can only
  read a file if you can see that asset, and only managers can upload. Pages show photos via
  **signed URLs** that stop working after one hour.
- **Search and filters are a GET form.** They end up in the URL (`/assets?q=dell&status=lost`),
  so the server page reads them and builds the query. Pages use `.range(from, to)` and
  `count: "exact"` for "Showing 21–22 of 22".
- **Statuses with a workflow are protected.** "In use" needs a holder (database CHECK), and the
  holder (`assigned_to`) can't be written by users at all: check-out/check-in (Phase 4) will
  set both. The form only offers Available, Under maintenance and Lost.

## Data flow example: creating a laptop with a photo
1. Manager opens **Assets → New asset**, picks category *Laptop*; the form shows the
   "Details for Laptop" card (OS, RAM…).
2. Submit → Server Action `saveAsset`:
   1. checks the role (`can(role, "manageAssets")`),
   2. validates the standard fields with Zod and the photo (type, max 5 MB),
   3. loads Laptop's active custom field definitions and validates `cf_os`, `cf_ram_gb`…,
   4. inserts the row through the normal Supabase client.
3. PostgreSQL: column privileges → `generate_asset_tag` (AST-00001) and `set_asset_user_columns`
   (created_by) triggers → RLS check (manager of this organization?) → composite FKs (category,
   department, location from the same organization?) → CHECK constraints.
4. The action uploads the photo to Storage (Storage RLS: manager + the asset exists in that
   organization) and saves its path in `photo_path`.
5. Redirect to `/assets/<id>`, which shows the asset with a signed photo URL.

## Rules the database enforces (and the tests prove)
| Rule | How |
|---|---|
| Company A never sees or changes company B's assets or photos | RLS on `assets` and on `storage.objects` |
| Staff see only assets assigned to them; can't create or edit | RLS select/insert/update policies |
| Only Owner/Admin delete assets | RLS delete policy |
| Tag is automatic, unique per organization, never changed | trigger + `unique (organization_id, asset_tag)` + no privilege |
| Category/department/location must be from the same organization | composite foreign keys |
| A category, department or location used by assets can't be deleted | foreign keys (restrict) |
| "In use" needs a holder; a held asset can't be "available" | CHECK constraints |
| Cost ≥ 0; custom fields must be a JSON object | CHECK constraints |
| Holder, creator, editor, organization can't be set by users | no column privilege; triggers fill creator/editor |

## Lessons learned (good for the report)
- **Ambiguous column names in policies.** The first storage policies used `name` inside
  `exists (select 1 from public.assets a where …)`. Because `assets` also has a `name` column,
  PostgreSQL read it as the *asset's* name, not the file path, and every upload was refused. The
  pgTAP test caught it; the fix migration writes `objects.name`. Always qualify columns in
  sub-queries inside policies.
- **React 19 form reset, again.** The category dropdown was first a "controlled" select. After a
  failed save React reset the form, the dropdown jumped back to "Choose a category" while the
  custom fields still showed — the browser test caught it. It now uses the same `key` trick as
  the other selects.
- **Server Action size limit.** Next.js accepts 1 MB per Server Action by default; photos can be
  5 MB, so `next.config.ts` raises `experimental.serverActions.bodySizeLimit` to 6 MB.

## Not in this phase
Documents per asset (invoices, manuals: table `asset_documents`) can reuse the same bucket and
policies later. Assignment history comes in Phase 4, the disposal workflow in Phase 6.
