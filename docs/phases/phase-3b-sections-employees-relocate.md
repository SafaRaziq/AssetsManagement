# Phase 3b — Sections, brands & models, employees, old tag, Relocate

Added after studying a real company spreadsheet of ~60 laptops (asset tag like
`ISB/FA/CP/2026/004-1`, serial, brand/model, specs, assigned to, date, department, location).
It also brings the core of Phase 4 (assignment + history), renamed **Relocate**.

## What was built
| Feature | Where |
|---|---|
| 5 menu sections: IT assets, Company vehicles, Machinery, Furniture, Office equipment | `asset_categories.section`, `lib/assets.ts` (`SECTIONS`), `app/(app)/assets/section/[section]/` |
| Shared asset list (all assets, a section, or "My assets") | `components/assets/asset-list.tsx` |
| Brands → models master data; the form shows only the chosen brand's models | `app/(app)/master-data/brands/`, `components/master-data/brand-dialogs.tsx` |
| Employees (people who hold assets, login optional) | `app/(app)/master-data/employees/`, `components/master-data/employee-dialog.tsx` |
| Old / company tag (searchable, may repeat) next to the automatic tag | `assets.old_tag` |
| Assign when registering a new asset | `components/assets/asset-form.tsx` ("Assign" card) |
| Relocate page (menu IT assets → Relocate) + history | `app/(app)/assets/section/[section]/relocate/`, `components/assets/relocate-form.tsx`, `components/assets/movement-history.tsx` |
| Database | `supabase/migrations/20261207110000_sections_brands_employees.sql`, `…110100_relocations.sql` |
| Tests (34 checks) | `supabase/tests/database/04_relocations.test.sql` |

## Key ideas to explain
- **Employees vs. users.** A *user* is a login account (Users & members). An *employee* is a
  person who can hold assets. Most supervisors never log in, so assets are assigned to
  employees. Linking an employee to a login (`employees.user_id`) lets that person see their
  own assets as Staff (RLS helper `is_my_employee`).
- **Model belongs to brand — enforced by one foreign key.** `models` has
  `unique (organization_id, brand_id, id)`, and assets reference
  `(organization_id, brand_id, model_id)`. A Dell asset therefore can't get an HP model, even
  if someone bypasses the form.
- **Relocate is one database function.** `relocate_asset()` locks the asset, checks the role,
  validates the new holder/location (same organization, active, not a no-op, date not in the
  future), writes a row in `asset_movements` and updates the asset — all in one transaction.
  The status follows automatically: Available → In use when someone gets it, back to
  Available when it is returned to the store.
- **History can't be changed.** Users have only SELECT on `asset_movements`; employees and
  locations that appear in it can't be deleted (mark them inactive instead).

## Data flow: relocating a laptop
1. IT assets → Relocate (or **Relocate** on an asset page, which pre-selects it).
2. The form shows "Currently: Ahmad Izzat at HQ" and pre-fills those values; the manager
   changes the holder to Zara and the location to Klang, date and reason.
3. Server Action `relocateAsset` validates with Zod and calls `supabase.rpc("relocate_asset")`.
4. PostgreSQL does the checks, inserts the history row (from Ahmad/HQ → Zara/Klang, moved_by =
   the manager) and updates the asset.
5. The page refreshes: the asset list, the asset page and "Recent relocations" all show it.

## Who can do what
| | Owner | Admin | Asset Manager | Staff |
|---|:-:|:-:|:-:|:-:|
| Section lists, Relocate, brands/models, employees | ✔ | ✔ | ✔ | |
| See own assets (if linked to an employee) | ✔ | ✔ | ✔ | ✔ |
| See other employees' details | ✔ | ✔ | ✔ | only their own record |
