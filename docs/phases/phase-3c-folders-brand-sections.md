# Phase 3c — Asset folders and brands per section

Requested by the student after testing: the section pages should work like folders, and the
asset form should not offer car brands for a laptop.

## What was built
| Feature | Where |
|---|---|
| Section page as folders: one folder per **category** (Laptop, Desktop…) | `app/(app)/assets/section/[section]/page.tsx` |
| Category folder: one folder per **brand** (Dell, HP… and "No brand") | `app/(app)/assets/section/[section]/folder/[category]/page.tsx` |
| Brand folder: the assets, **grouped by model** (one table per model) | `app/(app)/assets/section/[section]/folder/[category]/[brand]/page.tsx` |
| Breadcrumbs, folder card, model tables (shared) | `components/assets/section-folders.tsx` |
| The searchable table of a section moved to **List view** | `app/(app)/assets/section/[section]/list/page.tsx` |
| Brands belong to sections (checkboxes in Brands & models) | migration `20261208130000_brand_sections.sql`, `components/master-data/brand-dialogs.tsx` |
| Asset form offers only brands of the category's section | `components/assets/asset-form.tsx`, check in `app/(app)/assets/actions.ts` |
| Tests (6 checks) | `supabase/tests/database/08_brand_sections.test.sql` |

## Key ideas to explain
- **Folders are just URLs.** `/assets/section/it` → `/folder/<category id>` → `/<brand id>`
  ("none" = no brand). Each page is a Server Component that reads the ids from the URL, checks they
  belong to the section, and groups the assets with a `Map` in JavaScript. Breadcrumbs link back up.
- **Searching leaves the folders.** The search box sends you to the List view (`/list?q=...`),
  which has all filters and pages.
- **`brands.sections` is an array column** (`{it}`, `{it,office_equipment}`…). HP can be in IT *and*
  Office equipment (laptops and printers). Existing brands were filled in from the assets that already
  used them; new brands default to IT; a CHECK requires at least one section.
- **The form follows the category:** choosing "Laptop" (section IT) shows only IT brands; switching to
  "Company car" empties the brand and shows only vehicle brands. The Server Action checks it again, so
  a request that skips the form can't save a "Toyota laptop". An asset that already had a brand keeps it.
