# Maintaining AssetHub

A map of the code and step-by-step recipes for the changes you are most likely to make.
Read the first three sections once; use the rest when you need it.

---

## 1. The whole system in one picture

```
Browser ──► proxy.ts (keeps the login session fresh)
        ──► app/.../page.tsx           Server Component: runs on the server
               │  requireOrg()          who is logged in + their role (lib/org.ts)
               │  supabase.from(...)    database query
               ▼
            Supabase (PostgreSQL)       Row Level Security decides which rows come back
               ▲
        ──► app/.../actions.ts          Server Action: a form was submitted
               1. check the role         can(role, "...")      (lib/permissions.ts)
               2. validate the input     Zod schema            (lib/validations/)
               3. write to the database  insert / update / rpc (RLS checks again)
               4. revalidatePath + redirect, or return an error to the form
```

**Security lives in the database.** The checks in the app (hiding buttons, `can()`) are for a
friendly UI. The real rules are the RLS policies in `supabase/migrations/`, tested by
`supabase/tests/database/`. If you change who may do something, change the policy AND the test.

---

## 2. Project map

| Folder / file | What is in it |
|---|---|
| `app/page.tsx` | Public landing page |
| `components/landing/` | Public pages' design: `public-shell.tsx` (frame: fonts, fractal glass, header, footer), `parts.tsx` (Eyebrow, PillLink, Ribbon, NumberedList, CreamSheet), `hero-word.tsx` (giant name + arch), `fonts.ts` (Anton, Space Grotesk, Space Mono) |
| `app/about/page.tsx` | Public About page (listed in `PUBLIC_PATHS`, `lib/supabase/proxy.ts`) |
| `app/(auth)/` | Login and sign-up pages + their Server Actions (`actions.ts`) |
| `app/setup/` | First-time company setup, and "Join" / suspended / declined screens for non-members |
| `app/invite/[token]/` | Accept an invitation link |
| `app/(app)/` | Everything after login. `layout.tsx` = sidebar + top bar for all of them |
| `app/(app)/dashboard/` | Dashboard: filters in the URL (`?year=&month=&section=&category=`, links built by `dashboardHref()` in `lib/dashboard.ts`), counted in `page.tsx`; filter bar `components/dashboard/dashboard-filters.tsx`, charts `components/dashboard/charts.tsx` (click a year / month on the purchases chart = open it), "Updating…" pill `components/dashboard/dashboard-nav.tsx` |
| `app/(app)/assets/` | Asset register: list, detail `[id]`, new, edit, sections, Asset menu |
| `app/(app)/maintenance/` | Repairs and scheduled services; `[id]/` = one job with its Before / During / After photos (`components/maintenance/maintenance-photos.tsx`) |
| `app/(app)/master-data/` | Departments, locations, categories, brands & models, employees |
| `app/(app)/settings/` | My profile, Company settings, Users & members |
| `app/print/labels/` | Print page for QR labels and serial-number stickers (no sidebar) |
| `components/ui/` | shadcn/ui building blocks (Button, Card, Table ...). Rarely edited |
| `components/<area>/` | Pieces of one area, e.g. `components/assets/asset-form.tsx` |
| `components/app/` | App frame: `app-shell.tsx` (sidebar + top bar; sidebar colours = `.app-sidebar` in `app/globals.css`), `nav-link.tsx`; loading animation `morph-loader.tsx` (shape morph, also in buttons) and `page-loading.tsx` (what the `loading.tsx` files show) |
| `components/brand/` | Logo (`BrandMark`), fractal glass background, login page frame |
| `lib/` | Shared code without UI. See the table below |
| `supabase/migrations/` | Every database change, in date order. Never edit an old one |
| `supabase/tests/database/` | pgTAP tests (security rules) |
| `scripts/` | Command-line helpers (create admin, demo data, run tests, types) |
| `docs/` | This guide, database design, ERD, one write-up per phase |

### The `lib/` files

| File | What it is for |
|---|---|
| `lib/config.ts` | App name, locale and time zone |
| `lib/assets.ts` | Asset statuses, **SECTIONS** (name, icon, colour, form hints of each section) |
| `lib/format.ts` | How money, numbers and dates are shown |
| `lib/permissions.ts` | Role names as users see them, and which role may do what in the UI |
| `lib/brand-color.ts` | Company colour, readable variants for light / dark mode |
| `lib/labels.ts` | QR code / barcode drawing, label sizes and types |
| `lib/org.ts` | `getCompanyInfo()`, `getCurrentOrg()`, `requireOrg()` |
| `lib/auth.ts` | `getCurrentUser()`, `requireUser()` |
| `lib/asset-pages.ts` | Server helpers for the asset pages (`requireAssetManager()`, form options) |
| `lib/asset-picker.ts` | Loads assets for the searchable asset picker (`fetchPickerAssets()`) |
| `lib/photo-thumbs.ts` | Small preview photos for the lists: `makeThumbnail()` (sharp, 480 px WebP), `thumbPathOf()` (`photo-1.jpg` → `photo-1.thumb.webp`) |
| `lib/disposal.ts` | Disposal methods and statuses: labels, hints, badge colours |
| `lib/reports.ts` | The list of reports (`REPORTS`), their filters, the table shape |
| `lib/report-data.ts` | Builds each report's table from the database (server only); `bookValue()` |
| `lib/report-export.ts` | Turns a report table into a CSV or Excel (.xlsx) file |
| `lib/maintenance.ts` | Maintenance types and statuses, `todayIso()`, `addDays()` |
| `lib/i18n/` | English ⇄ Malay: `index.ts` (`t()` / `translate()`), `ms.ts` (the Malay dictionary), `server.ts` (`getT()`), `actions.ts` (BM / EN button) |
| `lib/validations/` | Zod schemas: what a valid form looks like |
| `lib/supabase/` | Database clients. `admin.ts` bypasses security: only for login accounts |
| `lib/supabase/database.types.ts` | Generated. Never edit by hand (see recipe 5.1) |

---

## 3. Where do I change ...?

| I want to change ... | Change it in |
|---|---|
| The product name (AssetHub) | `APP_NAME` in `lib/config.ts` |
| The company name, currency, tag prefix, colour | In the app: Settings → Company |
| Date format or time zone | `LOCALE` / `TIME_ZONE` in `lib/config.ts`, formats in `lib/format.ts` |
| The password rules (length, number, ...) | `PASSWORD_RULES` in `lib/password-rules.ts` (checklist in the browser AND the server check) |
| Live checks next to a field (red / green) | `LiveField` + `checkLiveForm` in `components/forms/live-field.tsx` |
| Who can hold an asset (person / department) | DB: `relocate_asset()` + CHECKs on assets (migration `department_holders`); UI: `components/assets/holder-select.tsx`, text: `holderLabel()` in `lib/assets.ts`. Assets link to departments twice: name the FK in Supabase selects |
| A price box (RM in front, thousand commas) | `MoneyField` in `components/forms/money-field.tsx`; the symbol comes from `currencySymbol()` in `lib/format.ts` |
| A section's name, icon, colour or form example texts | `SECTIONS` in `lib/assets.ts` |
| A role's display name or description | `ROLE_LABELS` / `ROLE_DESCRIPTIONS` in `lib/permissions.ts` |
| Which buttons a role sees | `PERMISSIONS` in `lib/permissions.ts` (and RLS, see 5.4) |
| A sidebar link | `components/app/app-shell.tsx` (`navItems`, `assetItems`, ...). Relocate is deliberately NOT in the sidebar (Relocate buttons on section/list/detail pages) |
| A new kind of notification | 1. migration: `alter type notification_kind add value ...` + a trigger that calls `notify_roles()` / `notify_user()`; 2. icon + colour in `NOTIFICATION_STYLE` (`lib/notifications.ts`) |
| Notification bell / page | `components/notifications/`, `app/(app)/notifications/` (page + actions), loaded in `app/(app)/layout.tsx` |
| Send message (Administrators) | `components/notifications/send-message-form.tsx`, `sendMessage` in `app/(app)/notifications/actions.ts`, RPC `send_message()` |
| Role change requests | My profile form `components/profile/self-service-forms.tsx`; approve/decline `components/members/role-request-actions.tsx`; RPCs `request_role()` / `decide_role_request()` |
| Register my staff record | My profile (`RegisterEmployeeForm`), RPC `register_my_employee()` |
| Brand logos | `lib/brands.ts` (bucket, size/type), `saveBrand` in `app/(app)/master-data/actions.ts`, slot in `app/(app)/master-data/brands/page.tsx` |
| Employees search / sort / staff no. picker | `components/master-data/employee-table.tsx` (live search + sort), `components/master-data/staff-no-field.tsx` (scrollable list, next free number, reserved numbers = `RESERVED_STAFF_NOS` in `lib/config.ts`) |
| Folder menu (right-click / ⋯: New folder, Rename, Delete, give "No brand" assets a brand) | `components/assets/folder-menu.tsx` (`FolderGrid`, `FolderWithMenu`, the pop-ups), actions in `app/(app)/assets/section/folder-actions.ts`, moving assets between brands = RPC `move_brand_folder()` (`supabase/migrations/20261223120000_move_brand_folder.sql`) |
| Dashboard low stock alert / "Waiting for approval" list | section 7 and 8 in `app/(app)/dashboard/page.tsx`; the minimum per category = `min_available` ("Minimum available" in `components/master-data/category-dialog.tsx`) |
| Replacement item / upgrade requests (form codes, reasons, section F choices) | `lib/item-requests.ts`; pages `app/(app)/item-requests/`; form `components/item-requests/item-request-form.tsx`; approve / complete `components/item-requests/item-request-actions.tsx`; rules `supabase/migrations/20261223140100_item_requests.sql` |
| Audit log (which tables are logged, what is skipped, who may read) | trigger `audit_row_change()` + attach list in `supabase/migrations/20261223150000_audit_log.sql` (add a table = one more `create trigger audit_<table>` line in a NEW migration); words for tables / fields / areas in `lib/audit-log.ts`; page + export `app/(app)/settings/audit-log/`; one line `components/audit/audit-entry.tsx`; asset page card `components/audit/asset-change-history.tsx` |
| Staff dashboard (what a Staff member sees) | the `seesAll ? … : …` part at the end of `app/(app)/dashboard/page.tsx` (4 numbers, 3 charts, Assets I hold) |
| Demo data part 5 (20 more of everything, done as the demo logins) | `scripts/demo-activity.mjs` (`npm run db:demo:activity`, `DRY_RUN=1` to test without saving) |
| The printed company forms (ARF/001, ARIF/002, AURF/003) | shared pieces `components/print/paper-form.tsx` (header, grey section bars, tick boxes, 3 signature columns); pages `app/print/item-request/[id]` and `app/print/undertaking/[id]` |
| Add a brand / model from the asset form | `components/assets/quick-add.tsx`, `quickAddBrand` / `quickAddModel` in `app/(app)/master-data/actions.ts` |
| Who sees Company settings | `viewCompanySettings` in `lib/permissions.ts` (Administrator, ICT Officer read-only) |
| A master data page link | `components/app/master-data-menu.tsx` (`MASTER_DATA_PAGES`): the "Master data" drop-down in the top bar |
| Profile menu (top right: My profile, Settings, Log out + "Log out?" pop-up) | `components/app/user-menu.tsx` |
| The "choose an asset" box (category + type to search) | `components/assets/asset-picker.tsx`, data from `lib/asset-picker.ts` |
| How many suggestions the asset picker shows | `MAX_SUGGESTIONS` in `components/assets/asset-picker.tsx` |
| Disposal method names / explanations | `DISPOSAL_METHOD_LABELS` / `DISPOSAL_METHOD_HINTS` in `lib/disposal.ts` |
| The disposal workflow rules (who approves, what happens) | the functions in `supabase/migrations/20261210090000_phase6_disposal.sql` |
| A report's columns, totals or headline numbers | its function in `lib/report-data.ts` (e.g. `registerReport`) |
| A report's title, description or filters | `REPORTS` in `lib/reports.ts` |
| How book value is calculated | `bookValue()` in `lib/report-data.ts` (straight-line over the category's useful life) |
| An asset's picture (own photo → same-model photo → category icon) | `<AssetPicture>` in `components/assets/asset-picture.tsx`, `displayPhotoUrls()` in `lib/asset-pages.ts`, SQL `asset_display_photo()` (20261217120000) and `asset_display_photos()` (20261217130000) |
| Size of the small preview photos in lists | `THUMB_SIZE` in `lib/photo-thumbs.ts` (and in `scripts/make-photo-previews.mjs`); lists pass `"thumb"` to `displayPhotoUrls()` / `signedPhotoUrls()`, the asset and edit pages keep the full photo |
| Asset requests (who may ask, approve, the pop-up texts) | page `app/(app)/asset-requests/` (page + actions), `components/asset-requests/`, texts + `whyNotRequestable()` in `lib/asset-requests.ts`, rules in `supabase/migrations/20261217100100_asset_requests.sql`; the "Open for asset requests" tick is in `components/assets/asset-form.tsx` |
| Asset returns (reasons, who confirms, where the asset goes) | reasons + labels in `lib/asset-returns.ts`, pop-up `components/asset-returns/return-button.tsx`, Received / Reject `components/asset-returns/return-actions.tsx`, actions at the end of `app/(app)/asset-requests/actions.ts`, sections on `app/(app)/asset-requests/page.tsx`, rules in `supabase/migrations/20261223100100_asset_returns.sql` |
| Demo data (30 employees, about 185 assets) | `scripts/load-demo-data.mjs` (part 1), `scripts/demo-company.mjs` (part 2), `scripts/demo-request-pool.mjs` (part 3: 20 spare computers open for requests), `scripts/demo-command-center.mjs` (part 4: monitors, TVs, Command Center, corrected details) |
| The logo | `components/brand/brand-mark.tsx` (`NexusGlyph`, the "connected N") + `app/icon.svg` (browser tab icon) |
| Scroll animations (split reveal, fade-up) | `components/landing/reveal.tsx` + CSS block "Landing + About page animations" in `app/globals.css` |
| Public pages' colours, glass, ribbons | CSS block "Public pages: editorial design on the fractal glass" in `app/globals.css` (`ink` = navy in light / cream in dark mode, fixed `navy` / `cream`, `glass-sheet`, `sheet-light`) |
| Dark mode colours (whole system: navy) | `.dark { ... }` in `app/globals.css` + `.dark .fractal-glass` base; keep `DARK_PAGE` in `lib/brand-color.ts` the same colour |
| Label sizes, QR contents | `LABEL_SIZES`, `QR_CONTENTS`, `qrText()` in `lib/labels.ts` |
| The look of a printed label | `components/labels/asset-label.tsx` |
| The glass design | "Fractal glass" block at the end of `app/globals.css` |
| Light / dark theme colours | `:root` and `.dark` at the top of `app/globals.css` |
| Assets per page in lists | `PAGE_SIZE` in `lib/assets.ts` |
| Landing page texts | the arrays at the top of `app/page.tsx` (hero = the text-only block under "Hero") |
| Landing page footer links | `LINKS` in `components/landing/landing-footer.tsx` (shown as [ About ] [ Features ] ...) |
| Bulk import (Excel / CSV) | `app/(app)/assets/import/` (page, actions, template route), checks in `lib/asset-import.ts` (columns = `IMPORT_COLUMNS`) |
| Social media icons + addresses (footer) | `SOCIAL_LINKS` in `lib/config.ts` (platform main pages for now, open in a new tab); icons in `components/landing/social-icons.tsx` |
| Step-by-step forms (steps, Next / Back) | `components/forms/step-form.tsx`, used by the asset, maintenance and disposal-request forms (see recipe 5.8) |
| A Malay translation | one line in `lib/i18n/ms.ts` (see recipe 5.7) |
| The asset undertaking form (print) | `app/print/undertaking/[id]/page.tsx`, data from SQL `asset_request_form()` |

---

## 4. How one page works: the asset detail page

Follow `/assets/<id>` through the code; every other page works the same way.

1. **URL → file.** `/assets/123` opens `app/(app)/assets/[id]/page.tsx`. `[id]` is a
   placeholder: `params.id` is `"123"`.
2. **Frame.** `app/(app)/layout.tsx` wraps it: it checks the login (`requireUser`), the company
   membership (`requireOrg`) and draws the sidebar (`components/app/app-shell.tsx`).
3. **Data.** The page asks Supabase for the asset. RLS only returns it if this user may see it
   (Staff: only assets assigned to them). No row → `notFound()` → 404 page.
4. **Buttons.** `can(role, "manageAssets")` decides whether Edit / Relocate / Print label show.
5. **Actions.** "Edit" opens `app/(app)/assets/[id]/edit/page.tsx`, which shows
   `components/assets/asset-form.tsx`. Saving calls `saveAsset` in `app/(app)/assets/actions.ts`:
   validate with `assetSchema` (`lib/validations/asset.ts`) → `update` → `redirect` back.

---

## 5. Recipes

### 5.1 Add a field to assets (example: `invoice_number`)

1. **Migration**: `npx supabase migration new asset_invoice_number`, then in the new file:
   ```sql
   alter table public.assets add column invoice_number text
     check (invoice_number is null or char_length(invoice_number) <= 50);
   -- Users may only write the columns they are granted (see the Phase 3 migration):
   grant insert (invoice_number), update (invoice_number) on public.assets to authenticated;
   ```
2. **Apply + types**: `npx supabase db push --db-url "$SUPABASE_DB_URL" --yes`, then
   `npm run db:types:linked` (TypeScript now knows the new column).
3. **Validation**: add `invoiceNumber: optionalText(50),` to `assetSchema` in
   `lib/validations/asset.ts`.
4. **Save**: add `invoice_number: d.invoiceNumber,` to `row` in `saveAsset`
   (`app/(app)/assets/actions.ts`).
5. **Form**: add `"invoice_number"` to the `asset` type and a `<TextField name="invoiceNumber" ...>`
   in `components/assets/asset-form.tsx`; add the column to the `select(...)` in
   `app/(app)/assets/[id]/edit/page.tsx`.
6. **Show it**: add `["Invoice number", asset.invoice_number]` to the `Facts` rows in
   `app/(app)/assets/[id]/page.tsx`.
7. `npm run lint`, `npm run build`, try it, commit.

Only needed for ONE category (e.g. engine size for vehicles)? Don't change the database: add a
**custom field** in Master data → Categories instead.

### 5.2 Add a page inside the app

1. Create `app/(app)/<name>/page.tsx` (copy a small page such as
   `app/(app)/master-data/departments/page.tsx`).
2. First line of the component: `const { organization, role } = await requireOrg();` and, if only
   some roles may open it, `if (!can(role, "...")) notFound();`.
3. Add a link in `components/app/app-shell.tsx`.
4. Loading animation: Next.js shows the nearest `loading.tsx` ABOVE the part of the address that
   changes. A new folder with more than one page inside (e.g. a list + `[id]`) gets a
   `loading.tsx` with one line: `export { PageLoading as default } from "@/components/app/page-loading";`
   Do NOT put one next to a page whose filters change only `?...` with `router.push` and should stay
   on screen while counting (the dashboard): use `useTransition` there instead (`dashboard-nav.tsx`).

### 5.3 Add an asset section (e.g. "Medical equipment")

1. Migration: `alter type public.asset_section add value 'medical';` then push and regenerate
   types (5.1 step 2).
2. Add one entry to `SECTIONS` in `lib/assets.ts` (value `medical`, slug, label, icon, colours,
   hints). The sidebar, Asset menu, Brands page, landing page and asset form pick it up.
3. In Master data → Categories, create categories in the new section; tick the section on the
   brands that belong to it.

### 5.4 Change who may do something

1. UI: `PERMISSIONS` in `lib/permissions.ts`.
2. Database: write a NEW migration that drops and re-creates the RLS policy (or changes the
   RPC function). Never edit an old migration that already ran.
3. Test: add a check to the matching file in `supabase/tests/database/`, run
   `npm run db:test:remote`.

### 5.5 Add a label size

Add a line to `LABEL_SIZES` in `lib/labels.ts`, e.g.
`xsmall: { label: "Tiny · 40 × 20 mm", width: 40, height: 20 },`. The print page offers it and
the label design scales itself (`--u` in `components/labels/asset-label.tsx`).

### 5.6 Add a report (example: "Assets bought per supplier")

1. **List it**: add an entry to `REPORTS` in `lib/reports.ts` (slug `by-supplier`, title,
   description, an icon from lucide-react, and which filters it offers).
2. **Build it**: in `lib/report-data.ts` add a function `supplierReport(filters, ctx)` that returns
   `{ columns, rows, totals, summary }` (copy `groupedReport` or `registerReport` as a start), and a
   `case "by-supplier":` line in `buildReport()`.
3. That's all: the card on /reports, the page /reports/by-supplier, the filters, the Excel and CSV
   export and the print view all come from these two places.

### 5.7 Translate a text into Malay

Every text on screen is written in English and passed through `t()`; in Malay mode `t()` looks it
up in `lib/i18n/ms.ts`. A text that is not in the dictionary simply stays English.

1. **Use t() in the page**: Server Component `const t = await getT();` (from `lib/i18n/server.ts`),
   Client Component `const t = useT();` (from `components/i18n/language-provider.tsx`), then
   `{t("Save changes")}`. With a number or a name: `t("{n} assets", { n: count })`.
   Labels, hints and placeholders of `TextField`, `SelectField`, ... and `FormMessage` texts are
   translated automatically, and so are the English props of `FormDialog` (title, description,
   submit text), `ButtonDialog`, `DeleteButton` (label, confirm question), `StatTile` and `BackLink`.
   Messages returned by Server Actions and Zod schemas are English keys too: add them to the dictionary.
2. **Add one line** to `MS` in `lib/i18n/ms.ts`: `"Save changes": "Simpan perubahan",`. The English
   text must match exactly (capitals, dots, `{placeholders}`).

The BM / EN button (`components/i18n/language-toggle.tsx`) stores the choice in the cookie `lang`.

### 5.8 Split a long form into steps

Use `<StepForm>` (`components/forms/step-form.tsx`) instead of `<form>`; see `components/disposals/request-form.tsx`
for the shortest example. Give it the Server Action, the form `state`, the submit button and a list of steps:
`{ title, description, fields: ["input names in this step"], content: <the inputs> }`.
All steps stay in the page (only hidden), so ONE submit sends every field. "Next" checks the `required` fields of
the step first; a server error opens the step listed in `fields`. When editing, pass `submitOnEveryStep`.
Required fields get a red star automatically (`TextField`, `SelectField`, `TextAreaField` with `required`).

---

### 5.9 Add an animated section to the landing / About page
0. A normal section is a plain `<section>` (the glass shows through; use `text-ink`, navy in light and
   cream in dark mode); a light one is `<CreamSheet>` (frosted sheet, always navy text). Label: `<Eyebrow>`; button: `<PillLink>`
   (tone `brand` / `navy` / `ghost`). Big headings use `font-display uppercase`.
1. Headline: `<SplitReveal as="h2" text={t("My headline")} />`: the words slide up one by one
   when it scrolls into view.
2. Any block: wrap it in `<Reveal delay={150}>…</Reveal>` (fades in and rises; `delay` in ms
   staggers cards: `delay={i * 120}`).
3. Add the Malay text of every new `t("…")` to `lib/i18n/ms.ts`.
4. People with "reduce motion" switched on see everything at once (end of the CSS block).

## 6. Rules that keep the system safe

- Every database change is a migration in `supabase/migrations/`; never change tables in the
  Supabase dashboard.
- New tables: `organization_id`, `revoke all ... from anon, authenticated`, grant only what is
  needed (column-level for UPDATE), enable RLS, add policies, add pgTAP tests.
- Work that touches several tables at once (approve access, relocate, ...) is ONE database
  function (RPC), so it succeeds or fails as a whole.
- `lib/supabase/admin.ts` (secret key) bypasses all security. Only for login accounts, and
  only after checking the role in code. Never import it in a Client Component.
- Secrets only in `.env.local`. Never put a secret in a `NEXT_PUBLIC_` variable.

---

## 7. Before every commit

```bash
npm run lint
npm run build
npm run db:test:remote     # only if you changed the database
```

---

## 8. Known traps (and the fix)

- **Supabase returns at most 1,000 rows per request.** Reports load everything with `fetchAll()`
  (lib/report-data.ts), which asks page by page. Use it for any new list that can grow past 1,000.
- **Exported text that starts with = + - @** would run as a formula in Excel. `safeText()` in
  `lib/report-export.ts` puts a `'` in front. Keep every export going through that file.
- **Useful life is in MONTHS.** 1 means one month (the asset is worth 0 after a month). The
  category form refuses less than 6.
- **Lists must show the small preview, not the full photo.** A phone photo can be 4 MB; a list of
  20 would be slow. Pass `"thumb"` to `displayPhotoUrls()` / `signedPhotoUrls()` in any new list.
  Photos without a preview (uploaded before 2026-12-22, or the preview failed) fall back to the
  full photo; `npm run photos:previews` makes the missing previews.

| Symptom | Cause | Fix |
|---|---|---|
| A `<select>` jumps back to its first option after a failed save | React resets forms after an action | Give the select `key={value}` (see `components/master-data/fields.tsx`) |
| An update "works" but nothing changes | RLS silently skips rows you may not change | `.select("id")` after `.update()` and treat 0 rows as "no permission" |
| TypeScript doesn't know a new column | Types are generated | `npm run db:types:linked` |
| A CHECK constraint lets bad data through | NULL counts as "passed" | Write checks that can't be NULL (`col is null or ...`) |
| A policy reads the wrong column | Unqualified name in a sub-query | Always write `table.column` inside policies |
| Dates one day off on Vercel | Server runs in UTC | Use `formatDate` / `formatDateTime` from `lib/format.ts` |
