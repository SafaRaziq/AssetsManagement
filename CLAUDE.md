@AGENTS.md

# AssetHub — project memory

Final-year Information System Management capstone: a **Company Asset Management System for
ONE company** (single-company since 2026-12-08; it was multi-tenant SaaS before). The company
name comes from the database (set up once on /setup), never hard-coded.

- Name: **Nexus | Asset Management** (2026-12-14; was AssetHub). The name lives in ONE place: `lib/config.ts` (`APP_NAME`).
  Never hard-code the product name anywhere else (use the constant).
- The student is still learning Next.js and Supabase and must be able to explain every
  file in the final presentation: prefer simple, readable, well-commented code over
  clever abstractions.

## Tech stack (do not change)
- Next.js 16 (App Router, TypeScript, Server Components + Server Actions)
  - NOTE: Next 16 renamed `middleware.ts` to **`proxy.ts`** (export `proxy`).
- Tailwind CSS v4 + shadcn/ui (`components.json`, components in `components/ui`)
- Supabase: PostgreSQL, Auth, Storage (asset photos/documents), Row Level Security
- `@supabase/ssr` for auth (browser client, server client, proxy session refresh)
- Supabase CLI; **all schema changes are SQL migrations in `supabase/migrations`**, never
  manual changes in the dashboard
- Zod (v4) for form validation (`lib/validations`)
- Deploy: Vercel (frontend) + Supabase cloud

## Folder layout
- `app/` routes (App Router) · `components/` (and `components/ui` for shadcn)
- `lib/config.ts` app name/constants · `lib/utils.ts` (`cn`, `isUuid`) · `lib/format.ts` dates/money
- `docs/MAINTENANCE.md`: project map + recipes for common changes (keep it up to date)
- `lib/supabase/client.ts` (Client Components) · `lib/supabase/server.ts` (Server
  Components/Actions) · `lib/supabase/proxy.ts` (session refresh, used by `/proxy.ts`)
- `lib/validations/` Zod schemas · `supabase/migrations/` SQL · `supabase/seed.sql`
- `docs/` ERD.md and DATABASE_DESIGN.md (used in the student's report)

## Single company & security rules (most important)
- The company = the ONE row in `organizations` (unique index `organizations_only_one`). The first
  user signs up, sets up the company on `/setup` and becomes Administrator. After that,
  people sign up and JOIN AS STAFF STRAIGHT AWAY (2026-12-18, student's choice: no approval; `join_company()`
  notifies the Administrators), or Administrators add / invite them. NO e-mail confirmation: `signUp` creates
  the account already confirmed with the admin client, logs in, calls `join_company()` → /dashboard.
  Suspended or rejected (old `access_requests`) people cannot join again.
  `get_company_info()` gives logged-out pages the name, "set up?" and `brand_color`.
- `lib/org.ts`: `getCompanyInfo()`, `getCurrentOrg()`, `requireOrg()` (non-members → `/setup`,
  which shows "No access yet"). No org switcher / current-org cookie any more.
- `organization_id`, composite FKs and RLS stay everywhere as a second line of defence. pgTAP
  files 01–05 drop the singleton index inside their transaction to test isolation with 2 orgs.
- **Every business table has `organization_id`**. RLS is enabled on every table; users can
  only read/write rows of organizations they belong to. Write policies carefully and
  **test them** (pgTAP tests in `supabase/tests`, run with `supabase test db`).
- RLS helpers are `SECURITY DEFINER` functions with `set search_path = ''`; use
  `(select auth.uid())` inside policies.
- Child rows reference parents with composite FKs `(organization_id, x_id)` so a row can
  never point to another tenant's data. `organization_id` can never be changed on update.
- Multi-table workflows (create org, accept invite, check-out/in, approve disposal) are
  Postgres functions (RPC) so they are atomic and permission-checked in one place.
- 5 roles: `admin`, `asset_manager`, `staff`, `viewer`, `auditor`. Shown as
  Administrator, **ICT Officer** (student's choice, keep it), Staff,
  Management / Viewer, Auditor (labels in `lib/permissions.ts`). Viewer/Auditor are read-only;
  Auditor also sees history/audit log. Staff can only view assets assigned to them + own staff record.
- Secrets: only in `.env.local` (git-ignored); keep `.env.example` updated. **Never** use
  the secret/service_role key in client code or in any `NEXT_PUBLIC_` variable.

## Asset scope
Any asset type (IT, vehicles, furniture, office equipment, machinery…).
- `assets` common fields: asset_tag (auto-generated, unique per org), name, category,
  department, location, status, purchase_date, purchase_cost, supplier, warranty_expiry,
  serial_number, photo, notes.
- Category-specific custom fields: definitions in `custom_field_definitions`, values in
  `assets.custom_fields` (JSONB).
- Statuses: Available, In Use, Under Maintenance, Lost, Disposed.

## Phases (build in order, ONE at a time)
0. Project setup + database design (done when the student approves the design)
1. Auth + organization onboarding + invite users + roles
2. Master data: departments, locations, categories, custom field definitions
3. Asset register: create/edit/view/list, search, filter, pagination, photo upload
4. Assignment: check-out to staff / check-in, full history
5. Maintenance records (scheduled + repair, cost, vendor)
6. Disposal workflow (request → approve → disposed)
7. QR code label per asset (scan → asset detail page)
8. Dashboard + reports (status, department, category, total value, warranty/expiry
   alerts), export CSV/Excel
9. Bulk import from Excel/CSV
10. Audit log (who changed what, when)

## Working agreement
- Work ONE phase at a time. At the end of each phase: explain in simple terms what was
  built, which files matter and how data flows; then STOP and wait for "continue".
- Commit with a clear message after each completed step.
- Maintain seed data: one demo organization with sample assets of different types.
- Run `npm run lint` and `npm run build` before committing code changes.

## Implementation notes (learned so far)
- `cacheComponents` is OFF in `next.config.ts` on purpose (stale auth redirects in the client
  router). Pages are dynamic per request. Don't re-enable without re-running the E2E flow.
- After any Server Action that changes login state or memberships, call
  `revalidatePath("/", "layout")` before `redirect()`.
- Each migration must `revoke all ... from anon, authenticated` on new tables and grant only the
  needed privileges (column-level for UPDATE), then enable RLS and add policies.
- Use composite FKs `(organization_id, x_id)` for child→parent links (Phase 2+): parent tables need
  `unique (organization_id, id)`.
- Local dev in the cloud sandbox: start `dockerd`, then
  `npx supabase start -x studio,imgproxy,vector,logflare,edge-runtime,supavisor,postgres-meta,mailpit`
  (port 54324 is reserved there). After schema changes run `npm run db:reset`, `npm run db:test`,
  `npm run db:types`; run `npx next typegen` before `tsc` if route types are missing.
- shadcn registry (ui.shadcn.com) is blocked in the sandbox: fetch component sources from
  `raw.githubusercontent.com/shadcn-ui/ui/main/apps/v4/registry/new-york-v4/ui/<name>.tsx` and
  rewrite imports (`"cn"` → `@/lib/utils`, `@/registry/new-york-v4/ui/` → `@/components/ui/`).
- Seed users: `*@example.com`, password `Password123!` (see `supabase/seed.sql`).
- Cloud demo data: `npm run db:demo` (`scripts/load-demo-data.mjs`) loads fictional employees EMP-011…022,
  15 assets and 5 logins (ict.officer/management/auditor/staff/staff2 @example.com, `Password123!`)
  into the company; it skips if EMP-011 exists. Maintenance demo jobs load separately (skip if any exist). All names are invented, none from the real spreadsheet.
- `lib/supabase/admin.ts` (secret key, bypasses RLS) is ONLY for login-account work the normal client
  can't do (admin add user / set password, and creating the confirmed account in public `signUp`).
  Check permissions in code before every use (sign-up has none: it only creates the login).
- Admins may change another user's name/password only if that user belongs to no other organization.
- Supabase CLI v3: `db push` targets local by default; use `--remote` (npm run db:push) for cloud.
- Dev DB is Supabase cloud (no Docker on this PC); `.env.local` holds its keys and `SUPABASE_DB_URL`.
  Without Docker: tests `npm run db:test:remote`, types `npm run db:types:linked`; migrations need
  `SUPABASE_DB_PASSWORD` (+ access token) for `npx supabase db push --remote`.
- React 19 resets forms after an action; a `<select>` then jumps back to its FIRST option. Always give
  selects with `defaultValue` a `key` of that value (see `components/master-data/fields.tsx`).
- CHECK constraints: a NULL result counts as "passed" — write CHECKs that can't evaluate to NULL.
- In policy sub-queries always qualify columns (`objects.name`, not `name`): an inner table with a
  column of the same name silently wins (Phase 3 storage bug).
- Without an access token, push migrations with `npx supabase db push --db-url "$SUPABASE_DB_URL" --yes`.
- Server Actions body limit is raised to 6 MB in `next.config.ts` (asset photos ≤ 4 MB: Vercel takes max 4.5 MB per request).
- Bulk inserts with supabase-js: give every row the same keys, missing keys are sent as NULL.
- Asset holder = EMPLOYEE (`assets.assigned_employee_id`), not a login. Only `relocate_asset()` changes it.
- RPC args that may be NULL are typed as non-null by the generator: cast (`as string`) with a comment.
- pgTAP name lookups (`where name = 'Finance'`) must also filter `organization_id = current_setting('test.org_a')`:
  the cloud DB has real/demo rows with the same names (broke tests 02–04 before).

## Status
- Phase 0: done (design approved 2026-12-07).
- Phase 1: done — auth, onboarding, org switcher, members, invitations, roles; 35 pgTAP tests;
  E2E browser flow verified.
- Extras (2026-12-07): landing page, dark mode toggle, collapsible sidebar, password eye toggle,
  My profile (name/password), admin add/edit/remove users.
- Phase 2: done — departments, locations (tree), categories, custom field definitions; 36 more
  pgTAP tests (71 total, run on cloud); browser-tested.
- Single company (2026-12-08): done — one org enforced in DB, /setup, closed sign-up, company
  portal landing page. Cloud: kept "My Company" (Infrasel deleted, its owner became Admin).
  NOT built from the old 2026-12-07 plan: role requests, activity log, logo upload. Ask before
  adding them. (Self sign-up with approval and a brand colour were added 2026-12-09.)
- Phase 3: done — asset register (list/search/filter/pages, create/edit/detail/delete, custom
  fields, photo upload to private bucket `asset-files`); 34 more pgTAP tests (105 total, cloud);
  28 browser checks. **Waiting for the student to test and say "continue".**
- Phase 3b (2026-12-07, from the student's real laptop spreadsheet): 5 menu sections (category.section),
  brands → models, employees (holders without login, optional user link), assets.old_tag, Relocate
  (relocate_asset RPC + asset_movements history) = core of Phase 4. 34 more pgTAP tests (139 total);
  20 browser checks. **Waiting for the student to test and say "continue".**
- The student's real spreadsheet has real employee names: never commit it or put names in the seed.
- Roles update (2026-12-08): viewer + auditor roles, new labels, "My staff information" on My profile,
  calm blue brand colour; 16 more pgTAP tests (155 total); 22 browser checks.
  Single company: 6 more pgTAP tests (161 total); 19 browser checks.
- Dashboard (2026-12-08): 4 stat tiles + 3 Chart.js charts: status doughnut, department columns, purchase value by year line
  in `components/dashboard/charts.tsx` (client) fed by `app/(app)/dashboard/page.tsx` (server). Staff
  see only their own count. Rest of Phase 8 (reports, warranty list, CSV/Excel export) still to do.
- Phase 5 (2026-12-08): done — `maintenance_records` (repair / scheduled service; scheduled → in_progress →
  completed / cancelled), trigger keeps asset status in step (in_progress → under_maintenance, back to
  in_use/available), /maintenance page (tiles, service-due reminders, tabs), form, card on asset page,
  7 demo jobs; 33 more pgTAP tests (194 total); 22 browser checks. **Waiting for "continue".**
- Asset menu (2026-12-08): /assets/menu, 3D tilt cards per section (`components/assets/tilt-card.tsx`).
- Folders + brand sections (2026-12-08): section page = folders Category → Brand → assets grouped by model
  (`app/(app)/assets/section/[section]/folder/...`, `components/assets/section-folders.tsx`); old table at
  `/assets/section/<slug>/list`. `brands.sections` (asset_section[]) — asset form offers only brands of the
  category's section, also checked in `saveAsset`. 6 more pgTAP tests (200 total); 22 browser checks.
- Fractal glass + self sign-up (2026-12-09): `components/brand/` (FractalGlass, AuthShell), CSS block
  "Fractal glass" + `glass-panel` utility in `app/globals.css`, colour from `organizations.brand_color`
  (Company settings picker, `lib/brand-color.ts`). Self sign-up with approval (`access_requests`,
  sidebar badge on Users & members). 22 more pgTAP tests (222 total). Not browser-tested end to end yet.
- In-app design + labels + clean-up (2026-12-09): app frame uses the company colour (`brand-scope` class +
  `brandStyle()`; text colours auto-darkened/lightened for contrast) and a quiet FractalGlass. Phase 7 done early:
  QR / serial-number labels (`lib/labels.ts` with bwip-js, `/print/labels`, Print label button, "print now?"
  after create, tick boxes + bulk print in the asset list; Owner/Admin/ICT Officer only). Maintainability:
  `SECTIONS` in lib/assets.ts is the single source for section name/icon/colour/hints; `lib/format.ts` for dates
  (company time zone, `TIME_ZONE`/`LOCALE` in lib/config.ts); `BackLink`, `BrandMark`, `isUuid` in lib/utils;
  docs/MAINTENANCE.md (map + recipes). Browser-tested as 6 users: 86 checks.
- Supabase's built-in e-mail is rate-limited (sign-up failed in testing): production needs custom SMTP.
- Phase 6 (2026-12-10): done — `disposal_requests` + RPCs request/review/complete/cancel_disposal (requester ≠ approver),
  guard trigger: `disposed` only via a completed request and final (no direct status update; seed/demo must go through
  a completed request). /disposals list, /disposals/new, /disposals/[id] (timeline + next-step forms), sidebar badge
  (Admin: pending, ICT Officer: approved). 40 more pgTAP tests (262 total); 42 browser checks. **Waiting for "continue".**
- Asset picker (2026-12-10): `components/assets/asset-picker.tsx` (category + type-to-search suggestions), data from
  `lib/asset-picker.ts`; used by Maintenance, Relocate and Disposal forms. Replace any long asset <select> with it.
- Demo company (2026-12-10): ONE site, HQ Shah Alam (ONE floor: rooms Open office, IT Store, Server Room, Reception, Meeting Room);
  30 employees, 137 assets. Part 2 of the demo data is `scripts/demo-company.mjs` (skips if EMP-040 exists).
  EMP-023 "Megat Naufal" (was EMP-013) and assets AST-00016/19/20 on the cloud were added by the student: keep them.
- Phase 8 (2026-12-10): done — /reports (8 reports: register, by category/department/location, per employee, expiry
  alerts incl. custom date fields with "expiry" in the key, maintenance costs, disposals), filters in the URL, Excel
  (write-excel-file/universal) + CSV (BOM, formula-injection guard) via route handler /reports/[slug]/export, print =
  A4 landscape. Book value = straight-line over category useful_life_months (form now min 6). Dashboard expiry card.
  `fetchAll()` pages past the 1,000-row limit. 35 browser checks. **Waiting for "continue".**
  The cloud "Laptop" category had useful_life_months = 1; set to 48 on 2026-12-23 when the student asked to fix unsuitable data.
- Sidebar + report filter (2026-12-10): sidebar groups start CLOSED (only the group of the current page opens);
  reports register/by-category/by-department/by-location have "New in year (bought)" = filter on purchase_date (`bought`).
- Clean-up (2026-12-11): sidebar = Dashboard/All assets/Reports + groups Assets, Settings (My profile + Users & members); Master data = drop-down in the top bar (`components/app/master-data-menu.tsx`);
  My profile + Company settings only in the profile menu. Single-site companies show room names without the site
  ("Open office", `lib/locations.ts`). Users & members: Add user / Invite in pop-ups (`components/app/button-dialog.tsx`).
- Header (2026-12-14): Master data = drop-down in the top bar; Settings group in the sidebar (My profile, Users & members).
- Notifications + sign-up approval (2026-12-14): `notifications` table written ONLY by triggers (new sign-up → admins;
  disposal pending → admins; approved → requester + ICT Officers; rejected → requester); handled ones auto-archive.
  Bell `components/notifications/notification-bell.tsx`, page /notifications (Inbox/Archived, archive/restore/delete).
  `asset_requests` was built later (2026-12-17, see below).
  pgTAP 09_access_requests (26) + 11_notifications (24): 290 total. 17 browser checks.
- Deployed (2026-12-14): https://nexus-asset-management.vercel.app (Vercel project `nexus-asset-management`, Hobby,
  connected to GitHub: every push to main deploys). `vercel.json` regions = hnd1 (Tokyo, next to Supabase).
  Supabase Auth URL Configuration must point to that address (student sets it in the dashboard).
- Self-service (2026-12-15): Admin "Send message" (notifications page, RPC `send_message`), role change requests
  (`role_requests`; My profile → Users & members approve/decline), "Register me as staff" on My profile
  (`register_my_employee`), brand logos (`brands.logo_path`, bucket `brand-logos`), Company settings only for
  Owner/Admin/ICT Officer (`viewCompanySettings`). pgTAP 12_self_service (42): 332 total. 13 browser checks.
- Staff numbers (2026-12-15): EMP-001…010 are RESERVED (`RESERVED_STAFF_NOS` in lib/config.ts; the student's
  choice): every existing number was shifted +10 on the cloud (now EMP-011…040) and in the demo scripts. The
  "next free" suggestion skips them; the staff-no. field lists them as "Reserved · free". Employees list: live
  search + sort (name / staff no.). Asset form: "+ New brand" / "+ New model" (`components/assets/quick-add.tsx`,
  `quickAddBrand` / `quickAddModel`), no need to go to Master data first.
- 5 roles (2026-12-17): Administrator (Owner) merged into Administrator (migration `merge_owner_into_admin`):
  enum value `owner` kept but blocked by CHECK constraints; any Administrator can manage other Administrators
  and delete the company; trigger keeps at least one active Administrator. pgTAP 333 total.
- Asset requests (2026-12-17): `assets.requestable` ("Open for asset requests" tick on the Edit page, default OFF:
  Available ≠ requestable) + `asset_requests` (pending → approved/rejected/cancelled, one pending per asset; approve =
  `relocate_asset` to the requester's staff record). RPCs request_asset / review_asset_request / cancel_asset_request,
  lists requestable_assets() + my_asset_requests() (security definer, harmless fields). Page /asset-requests (sidebar for
  everyone, badge for Admin/ICT; button on Asset menu); "Request this asset" / "Not available" pop-up on the asset page.
  Demo part 3 `scripts/demo-request-pool.mjs`: 20 spare laptops/desktops AST-00149…168 in the IT Store (requestable).
  pgTAP 13_asset_requests (41): 374 total. 14 browser checks. 19 tables now.
  Clean picture-card UI (2026-12-17): photo or category icon (`components/asset-requests/asset-picture.tsx`), specs only in
  the pop-up, category pills; members may read photos of requestable assets (`is_requestable_photo()` storage policy).
  No own photo → photo of another asset of the same model (`asset_display_photo()`), else the icon.
- Pictures everywhere (2026-12-17): asset list, model folders and the asset page use the same rule via RPC
  `asset_display_photos(ids)` + `displayPhotoUrls()` (lib/asset-pages.ts) and `<AssetPicture>` (components/assets/);
  storage policy `is_visible_display_photo()` (replaces is_requestable_photo) lets Staff read the borrowed model photo of
  assets they hold. Asset page labels it "Photo of the same model". pgTAP 377 total.
- Self sign-up without approval (2026-12-18): migration `self_signup_no_approval` (`join_company()`), /setup shows
  "Join <company>" instead of "Waiting for approval". pgTAP 14_self_signup (9): 386 total.
- Dashboard (2026-12-18): greeting banner, filters in the URL (bought in year, section pills, category), KPI tiles with
  icons, a clickable tile per section, top categories, purchases per month when a year is chosen, recently added
  (with pictures). 15 browser checks.
- Sidebar + motion (2026-12-21): sidebar = solid panel in a deep shade of the company colour, white text, active page =
  white pill (`.app-sidebar` in globals.css, `components/app/nav-link.tsx`); groups slide open (grid-rows, `inert` when
  closed). Dashboard: `animate-fade-up` / `animate-grow-x` utilities (stagger with style `--i`), `CountUp`
  (`components/dashboard/count-up.tsx`, glides to the new value on filter change), Chart.js animations; all off
  for prefers-reduced-motion. 15 browser checks.
- Maintenance photos (2026-12-21): `maintenance_photos` (stage before/during/after, max 10 per stage, path must be in
  `<org>/<asset>/maintenance/<job>/`), job page `/maintenance/[id]` (3 columns, multi-select / drag & drop / phone camera,
  shrunk in the browser to 1600 px JPG, sent one by one; viewer with Move to / Delete). Saving a job opens its page.
  Roles: add/move = Admin + ICT Officer; delete = ICT only while the job is open, Admin always (finished = evidence,
  also locked on the files by a RESTRICTIVE storage policy); everyone who sees the job sees its photos.
  pgTAP 15_maintenance_photos (22): 408 total. 17 browser checks. 20 tables now.
- Damaged status (2026-12-22 as "Broken", renamed 2026-12-23: enum value `damaged`, violet), set by hand (also on held
  assets); a repair in progress → under_maintenance → back to in_use/available (a cancelled repair does NOT restore Damaged). pgTAP 16 (9).
- Undertaking form (2026-12-22): `/print/undertaking/[id]` (A4, one page, signatures), data from RPC
  `asset_request_form()` (requester or Admin/ICT; no cost). Offered after "Send request" and in the request lists. pgTAP 17 (8).
- English ⇄ Malay (2026-12-22): BM / EN button (top bar + login pages), cookie `lang`, `html lang`. `t()` from
  `lib/i18n` (server `getT()`, client `useT()`, `<Tr>`), dictionary `lib/i18n/ms.ts` (missing text stays English,
  on purpose). Translated: menu, login/sign-up, dashboard, asset menu, asset requests, maintenance list + job page +
  photos, status/role labels, shared form fields/messages, undertaking form (prints in the chosen language).
  2026-12-24: EVERY app page translated (assets, folders, relocate, master data + pop-ups, disposals, reports, settings,
  notifications incl. the fixed titles from the DB, setup / invite, print labels, server + Zod messages, bulk import).
  Shared parts translate their own English props: FormDialog, ButtonDialog, DeleteButton, StatTile, BackLink, fields.tsx
  (also placeholders), SubmitButton. On purpose still English: the paper forms (paper-form.tsx), printed stickers, export
  files (Excel / CSV column names), data typed by users. Malay text is longer: check layouts (the form must stay ONE A4
  page). pgTAP 425 total; 15 browser checks + 60 Malay checks (2026-12-24).
- Demo data part 4 (2026-12-23): `scripts/demo-command-center.mjs`: categories Monitor + "TV & video wall", brands
  Samsung/LG, room "Command Center" (video wall, 75" displays, operator monitors + workstations), TVs in Meeting Room /
  Reception, 4 requestable spare monitors, a 24" monitor per desktop user (AST-00169…195); `fixDemoDetails()` corrected
  AST-00016 (Bezza RM 400,000 → 49,980), AST-00019/20 details, motorcycle road fields, Laptop life 48, Motorcycle 60.
- Asset returns (2026-12-23): `asset_returns` (21 tables now). The holder returns an asset (In use / Damaged) to HQ with a
  reason (repair / upgrade / not needed / leaving / other + details); Admin/ICT confirm "Received" (choose room, IT Store
  first → `relocate_asset` to no holder; repair → Damaged) or reject (reason). On /asset-requests (Returns waiting,
  My assets with Return button, My returns, Return history) and the asset page; sidebar badge counts returns too;
  notification kinds asset_return / asset_return_decided. `ReturnAssetButton` stays mounted when waiting (else the
  success message vanishes on refresh). pgTAP 18_asset_returns (27): 452 total. 12 browser checks.
- Landing + forms (2026-12-22): text-only hero ("Every asset. / One place.") and minimal footer (LINKS: Features,
  Asset groups, Log in, Sign up; `#features` / `#asset-groups` anchors). `StepForm` (components/forms/step-form.tsx):
  asset form 4 steps, maintenance 3, disposal request 3 (all inputs stay in the DOM, form is `noValidate`, steps are
  checked with checkValidity; server field errors open their step; editing = Save on every step). Required fields
  show a red star (fields.tsx `FieldLabel`); AssetPicker `required`. 23 browser checks.
- Landing + About + logo (2026-12-22): BM / EN button on the public pages (landing, About, footer all via t()); scroll
  animations `SplitReveal` / `Reveal` (`components/landing/reveal.tsx`, CSS in globals.css, IntersectionObserver, off for
  reduced motion). Public `/about` (in PUBLIC_PATHS): what Nexus is, 4 life steps, 5 roles. No photo.
  Final design (student's choice, after rejecting a colourful version and a plain one): bold editorial style on
  NAVY + CREAM with the company colour as the only accent, ON the fractal glass like the login page (one fixed
  `FractalGlass` in `PublicShell`; normal sections see-through, light sections = `CreamSheet`, frosted `glass-sheet`).
  Light + dark mode (2026-12-22): sun/moon button on the public header too; light = pale glass + navy text, dark = navy
  glass + cream text (`text-ink`). Dark mode is NAVY everywhere: landing, login/sign-up and inside the app (`.dark` tokens,
  dark glass base #0b1533, `DARK_PAGE` in lib/brand-color.ts). Footer = one simple row (no giant wordmark). Anton (huge capitals), Space Mono (labels/buttons), Space Grotesk (text) only on public pages
  (`components/landing/fonts.ts`). Hero: giant name with an arch (`hero-word.tsx`, two copies of the word),
  tilted scrolling ribbons, numbered 01-04 lists, roles as "access pass" cards.
  No place names / "EST." on the page (student's request). 17 + 7 browser checks.
  Language button: Malaysian flag + BM / US flag + EN. New logo "connected N" (`NexusGlyph` in brand-mark.tsx, `app/icon.svg`; favicon.ico removed); `APP_SHORT_NAME` in config.
- Footer + speed check (2026-12-22): footer links as [ About ] [ Features ] ..., placeholder social icons (Instagram,
  Threads, Facebook, X; `SOCIAL_LINKS` in lib/config.ts; since 2026-12-24 the platform main pages, new tab, until the company has accounts).
  Speed findings: live site pages ~1.1 s (Vercel + Supabase both in Tokyo); local server ~1.2-1.6 s because every
  Supabase call goes Malaysia -> Tokyo (0.2-1.7 s each); one 25 s login was a network spike, not code. The drifting
  glass cost ~38% more browser work while scrolling, so long public pages use `<FractalGlass still>` (login keeps the
  drift). `getCompanyInfo()` retries once (a hiccup showed the default name/colour). Lists still download full-size
  photos for small thumbnails (e.g. 447 px shown at 40 px, ~1.2 MB on /asset-requests): possible later improvement.
- Photo previews (2026-12-22): every asset photo gets a small copy next to it (`photo-1.jpg` -> `photo-1.thumb.webp`,
  480 px WebP, `lib/photo-thumbs.ts` with sharp, made in `saveAsset`; removed with the photo). Lists (asset list, folders,
  dashboard, asset requests, maintenance job) pass "thumb" to `displayPhotoUrls()` / `signedPhotoUrls()` and fall back to the
  full photo; asset + edit pages keep the full photo. SQL `photo_thumb_path()`; `is_visible_display_photo()` also allows the
  preview of a borrowed same-model photo. `npm run photos:previews` made the 81 existing ones (12.7 MB -> 0.86 MB).
  Images on /assets 458 -> 67 KB, /asset-requests 1,256 -> 108 KB. pgTAP 19_photo_previews (8): 460 total. 16 browser checks.
  Brand logos (~430 KB on /master-data/brands) still full size: possible later improvement.
- Loading + month filter + Asset menu (2026-12-22): shape-morph loading animation `components/app/morph-loader.tsx`
  (one clip-path polygon with 48 corners morphs circle -> cookie -> pentagon -> clover -> burst -> pill and turns; CSS built
  in TS, one <style> via React 19 hoisting; company colour; pulse only for reduced motion). `loading.tsx` in (app) and in
  the 13 folders with several pages (all re-export `components/app/page-loading.tsx`); fades in after 0.15 s. Prefetches
  of the loading state are cheap (~13 ms, the app layout is NOT re-run). Buttons (SubmitButton, quick add, photo
  delete/upload) show the small shape. Dashboard: `?month=` (only with a year; month list shows counts per month),
  "This month" button, chart click (year -> months -> days; days = columns), "Updating…" pill while counting
  (`DashboardNav` with useTransition; no loading.tsx next to the dashboard page on purpose). Asset menu redesigned:
  overview card (total, value, status bar with clickable legend, search box) + section tilt cards (small pictures,
  available / in use / other bar, top categories, value; 3 + 2 layout). 19 + 8 browser checks; 24 pages smoke-tested.
- Folder menu (2026-12-23): on the section and category folder pages Admin/ICT right-click (or the ⋯ button) a folder: New folder / Rename / Delete like a computer. Section page = categories (delete only when empty). Category page = brands (New folder = new brand in that section, shown as an empty folder; Rename = rename the brand everywhere; Delete when empty, else "move the assets to which brand?"). "No brand" folder: "Give these assets a brand" = RPC `move_brand_folder()` (makes the brand/models if missing). `components/assets/folder-menu.tsx`, `app/(app)/assets/section/folder-actions.ts`. pgTAP 20_brand_folders (12): 472 total. 10 browser checks.
- Asset categories page (2026-12-23): one card per asset group (SECTIONS order), categories A-Z, jump pills, "+ Add" per group starts in that group (`CategoryDialog defaultSection`). No DB change. 4 browser checks.
- Dashboard attention (2026-12-23): 6 KPI tiles (registered, available, assigned, under maintenance, disposed, total value), Low stock alert (`asset_categories.min_available`, "Minimum available" on the category form, empty = no alert; counts Available assets, ignores the purchase period), Waiting for approval (counts of pending asset requests / returns / disposals, approved disposals, role requests for Admin), Recent asset movements (last 6 `asset_movements`). Cloud: Laptop minimum = 5. pgTAP 21 (6): 478 total. 13 browser checks.
- Replacement item + upgrade requests (2026-12-23): `item_requests` (22 tables now), kind replacement / upgrade, forms
  IT/ARIF/002 + IT/AURF/003 (codes, effective dates, labels in `lib/item-requests.ts`; NO logo, company name from the DB).
  The holder (or Admin/ICT for them; applicant = asset's holder) fills C-E; Admin/ICT approve / reject, then fill section F
  (complete). RPCs submit / review / complete / cancel_item_request + `item_request_list()` (list, detail and print; RLS rule
  inside). Pages /item-requests (list), /new?kind=&asset=, /[id] (sections A-F + next step), print `/print/item-request/[id]`
  (one A4 page, 3 signature columns, HOD signs on paper). Buttons "Replacement item" / "Upgrade" (IT only) on the asset page;
  sidebar "Replacement & upgrade" + badge; dashboard Waiting rows; notification kinds item_request / item_request_decided.
  Asset request print (/print/undertaking/[id]) restyled as Asset Request Form IT/ARF/001; the paper forms print in ENGLISH
  like the originals (`components/print/paper-form.tsx`). pgTAP 22_item_requests (28): 506 total. 21 browser checks.
- Dashboard layout (2026-12-23, after "too crowded" twice): banner = greeting + "Needs attention" drop-down top right (`components/dashboard/attention-menu.tsx`, radix Popover: waiting requests, low stock, expiring soon) + filters + slim strip of 6 numbers (`Stat`). Then CHARTS FIRST in 4 tabs (`chart-tabs.tsx`, only the open tab is drawn): Overview (status, value by asset group, purchases, top categories), Value & age (purchase cost vs book value per group, asset age), Departments & rooms, Warranty & maintenance (warranty doughnut, maintenance cost last 12 months). New chart shapes in charts.tsx: HorizontalBars, SimpleColumns, PairedColumns, LegendDoughnut. Below: Asset groups (hidden by default) + Recent activity, each with Hide / Show (cookie `dashboard_hidden`). 13 browser checks.
- Phase 9 (bulk import): skipped 2026-12-23, then BUILT 2026-12-24 at the student's request (see the Bulk import note below).
- Phase 10 audit log (2026-12-23): done. `audit_log` (23 tables now), written ONLY by trigger `audit_row_change()` on 18 tables
  (not notifications / asset_movements / access_requests / profiles); UPDATE keeps only changed fields (old + new), skips id,
  created/updated_at/_by, invitation token, next_asset_number; actor name + role copied; `asset_id` links maintenance /
  requests / disposals to their asset. Read = Administrator + Auditor (RLS); nobody can edit or delete (no grants + guard
  trigger; only a company delete takes its log along). Page /settings/audit-log under Settings in the sidebar (filters in the
  URL, 50 per page, Excel / CSV = one row per changed field), "Change history" card on the asset page (Admin/Auditor).
  Scripts run as the DB owner show as "System". pgTAP 23_audit_log (23): 529 total. 27 browser checks.
- Staff dashboard (2026-12-23): 4 numbers (assets I hold, in repair or damaged, my open requests, warranty ends soon), charts
  My assets by status, Warranty of my assets, My requests (all request kinds by step), and an Assets I hold list.
- Demo data part 5 (2026-12-23): `scripts/demo-activity.mjs` (`npm run db:demo:activity`; skips if EMP-041 exists; `DRY_RUN=1`
  rolls back): EMP-041…060, 20 assets (AST-00196…), 20 maintenance jobs + 37 demo photos ("Demo photo" band on the model
  photo), 20 asset requests, 20 returns, 20 replacement / upgrade requests, 20 disposals. Every step runs AS the demo login
  through the real RPCs (audit log shows names); disposal approval has no demo Admin login, so it is done by the DB owner
  ("System" in the log, reviewed_by = first Administrator).
- A Server Component cannot import a string constant from a "use client" file (it becomes a client reference): e.g.
  `selectClass` from components/master-data/fields.tsx; the audit page keeps its own copy.
- Price boxes (2026-12-23): `MoneyField` (components/forms/money-field.tsx): currency symbol in front ("MYR" -> "RM" via `currencySymbol()` in lib/format.ts), thousand commas while typing (cursor kept in place), cents added on leave. Used for purchase cost, maintenance cost, disposal estimated / received value. The Zod schemas already strip commas. 12 browser checks.
- Live form checks + password guidance (2026-12-23): `LiveField` (components/forms/live-field.tsx: red (!) / green tick + "Looks good!" after leaving the box once, `checkLiveForm` on a `noValidate` form stops the submit via setCustomValidity) on log-in and sign-up. `NewPasswordField` (strength bar + 4-rule checklist) on sign-up, change password, admin add / edit user. Rules in ONE list `lib/password-rules.ts` (8+ chars, number, special, uppercase), also enforced by `newPasswordSchema`; log-in only checks that a password was typed. 20 browser checks.
- Department holders (2026-12-24, student's choice instead of a new status): an asset is held by a PERSON (`assigned_employee_id`) OR a whole DEPARTMENT (`assigned_department_id`, shared printer / Wi-Fi / TV / AC), never both; held = In use, nobody = Available (a real spare). CHECKs `assets_one_holder` / `assets_in_use_needs_holder` / `assets_holder_not_available`; `asset_movements.from/to_department_id`; `relocate_asset(..., p_to_department_id)` (also sets department_id = holder); maintenance trigger + complete_disposal know departments. UI: ONE "Held by" drop-down (`components/assets/holder-select.tsx`, values "", "emp:<id>", "dept:<id>", parsed by `holderField`), text via `holderLabel()` ("Administration (shared)"). Data moved once: 49 shared items to their department; Available kept = IT Store spares, vehicles, 3 office chairs. **assets has TWO links to departments: embeds must say which** (`departments!assets_organization_id_department_id_fkey` = charged to, `departments!assets_assigned_department_fk` = held by). Loans / borrowing: NOT wanted. pgTAP 24 (20): 549 total. 15 browser checks.
- Brand cards + Asset menu (2026-12-24): brand flip cards all h-72 (logo big on white, dark bottom fade with name + sections,
  round Edit / Delete top right; `FlipCard` front = full-bleed picture, back list scrolls). Asset menu: hero in the company colour
  with a status ring that draws itself (`@property --ring-sweep`), status pills, search; section cards with fanning photos,
  light sweep, big faint icon; "Recently added" strip (`.ribbon-track`, pauses on hover). CSS block "Asset menu" in globals.css.
  3 spare Epson EB-X51 projectors AST-00218…220 added straight in the cloud DB (IT Store, requestable). 9 browser checks.
- Forgot password (2026-12-24): NO e-mail; "Forgot password?" on the log-in page -> public /forgot-password -> RPC
  `request_password_reset(email)` (anon; saves a request only for an ACTIVE member, one open per person, same answer
  always) -> `password_reset_requests` (24 tables) + notification kind `password_reset` to Administrators. Users &
  members: card "Password reset requests" (Set new password = `resetForgottenPassword`, admin client; Dismiss) +
  sidebar badge; setting a password in Edit user also closes the request (`close_password_reset`). pgTAP 25 (16): 565 total.
  Browser-tested logged-out side (6 checks); the Administrator side needs an Admin login (there is no demo Admin).
- Bulk import (2026-12-24): /assets/import, NOT in the sidebar: "Import" button on All assets (Admin + ICT Officer).
  Template `/assets/import/template?format=xlsx|csv` (Excel has a "Lists" sheet from Master data). `lib/asset-import.ts`:
  IMPORT_COLUMNS, readImportFile (read-excel-file/node or own CSV parser), loadLookups, checkRows (names must exist in
  Master data; serial / old tag must be new; holder = staff no. or department -> In use; Available / Damaged / Lost;
  max 500 rows, 2 MB). Messages are {text, vars} so the page translates them. `actions.ts`: checkImport (saves nothing),
  runImport (checks again, ONE insert = all or nothing, then relocate_asset per held row, reason "Imported from a file").
  Test assets AST-00221 / AST-00222 ("UAT import test ...") were left on the cloud: only an Administrator can delete them.
