# Phase 2 — Master data: departments, locations, categories, custom fields

Master data is the "lists" the asset register (Phase 3) will choose from: which department
an asset belongs to, where it is kept, what kind of asset it is, and which extra fields that
kind of asset has.

## What was built
| Feature | Where |
|---|---|
| Departments (name, code, head, active) | `app/(app)/master-data/departments/` |
| Locations as a tree (Building → Floor → Room) | `app/(app)/master-data/locations/`, `lib/locations.ts` |
| Asset categories (name, code, description, useful life) | `app/(app)/master-data/categories/` |
| Custom fields per category (text, number, date, yes/no, dropdown) | `app/(app)/master-data/categories/[id]/` |
| All save/delete Server Actions | `app/(app)/master-data/actions.ts` |
| Pop-up forms and shared form fields | `components/master-data/` |
| Form validation (Zod) | `lib/validations/master-data.ts` |
| Database tables, RLS, triggers | `supabase/migrations/20261207043347_phase2_master_data.sql` (+ fix `…043645_…`) |
| Security tests (36 checks) | `supabase/tests/database/02_master_data_rls.test.sql` |
| Demo data | `supabase/seed.sql` (Phase 2 section) |

Who can use it: **Owner, Admin and Asset Manager** (menu "Master data"). Staff don't see the
menu and get a 404 page; the database also refuses their changes (RLS).

## Key files to explain in the presentation
- **The migration**: four tables, each with `organization_id`, RLS policies
  (read = any member, write = Owner/Admin/Asset Manager) and column-level privileges.
- **`app/(app)/master-data/actions.ts`**: every save follows the same 4 steps: find the current
  organization, validate with Zod, insert or update through the normal Supabase client (so RLS
  is the guard), then `revalidatePath` to refresh the page.
- **`components/master-data/form-dialog.tsx`**: one reusable pop-up form used by all four screens.
- **`lib/locations.ts`**: turns the flat list of locations into a tree (parent, then children).
- **`lib/db-errors.ts`**: turns database error codes into readable messages.

## Data flow example: adding a custom field
1. On a category page, the manager clicks **Add field**; `CustomFieldDialog` opens a form.
2. Typing the label "Plate Number" shows the key preview `plate_number` (`toFieldKey`).
3. Submit → Server Action `saveCustomField` → Zod checks the label, the type, and that a
   dropdown has at least one choice.
4. The action inserts into `custom_field_definitions` with `field_key = plate_number`.
5. PostgreSQL then checks:
   - **RLS**: is the user Owner/Admin/Asset Manager of this organization?
   - **Composite FK** `(organization_id, category_id)`: is the category in the **same** organization?
   - **Unique** `(category_id, field_key)`: no second `plate_number` in this category.
   - **CHECK**: dropdown fields need a non-empty list of choices; other types have none.
6. Success → the dialog closes and the page shows the new field.

In Phase 3 the asset form will read these definitions and store the values in
`assets.custom_fields` (JSONB), e.g. `{"plate_number": "WXY 1234"}`.

## Rules the database enforces (and the tests prove)
| Rule | How |
|---|---|
| Company A never sees or changes company B's master data | RLS with `is_org_member` / `has_org_role` |
| Staff can read but not create, edit or delete | RLS write policies only allow MGR roles |
| A custom field / sub-location can't point to another company's row | composite foreign keys |
| The head of a department must be a member of the same company | composite FK to `organization_members` |
| When the head leaves the company, the head is cleared | `on delete set null (head_user_id)` |
| No duplicate names (case-insensitive) per company | unique index on `lower(name)` |
| A location can't be put inside itself or its own children | trigger `prevent_location_cycle` |
| A location with sub-locations can't be deleted | FK `on delete restrict` |
| Deleting a category deletes its custom fields | FK `on delete cascade` |
| A field's key and type can't change after creation | no UPDATE privilege on those columns |
| `organization_id` can never change | no UPDATE privilege + trigger `prevent_org_change` |

## Lessons learned (good for the report)
- **NULL in CHECK constraints.** The first version of the "dropdown needs choices" rule let an
  empty dropdown through: with `options = NULL` the expression was NULL, and PostgreSQL treats
  a NULL CHECK result as *passed*. The pgTAP test caught it; a second migration replaced it
  with a `CASE` expression that is always true or false.
- **React 19 form reset and `<select>`.** After a form action, React resets the form. A
  `<select>` returned to its first option instead of the user's choice, so a failed "dropdown"
  field was saved as "text" on the second try. The browser test caught it; selects now get a
  `key` so React re-creates them with the right option (see `components/master-data/fields.tsx`).

## Running the tests without Docker
`supabase test db` needs Docker. `npm run db:test:remote` (`scripts/run-pgtap.mjs`) runs the
same files directly against the database in `SUPABASE_DB_URL`. Every test file ends with
`ROLLBACK`, so test users and rows are never kept.
