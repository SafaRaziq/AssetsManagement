# AssetHub — Database Design (Proposal, Phase 0)

> Status: **approved** (2026-12-07). Implemented phase by phase as SQL migrations in
> `supabase/migrations/`.
> Diagram: see [ERD.md](./ERD.md).

## 1. Design principles

> **Update 2026-12-08: single company.** The system now serves ONE company. A unique index
> (`organizations_only_one`) allows only one row in `organizations`; the first user creates it
> on `/setup`. After that people sign up and join as Staff straight away (since 2026-12-18), or an
> Administrator adds / invites them. The `organization_id` columns,
> composite foreign keys and RLS below were kept: they still decide *who* may see or change
> each row (by role), and they keep the design safe if a second company is ever needed.
> Logged-out pages read the company name through `get_company_info()`.

1. **Multi-tenant, shared database.** All companies share the same tables. Every business
   table has an `organization_id` column, and **Row Level Security (RLS)** filters every
   query so a user only ever sees rows of organizations they belong to.
2. **Membership drives access.** `organization_members` links a user to an organization
   with a role (`owner`, `admin`, `asset_manager`, `staff`, `viewer`, `auditor`). Every RLS policy asks the
   question: *"Is the current user a member of this row's organization, with a role that
   is allowed to do this?"*
3. **No cross-tenant references.** Child tables use **composite foreign keys**
   `(organization_id, parent_id) → parent(organization_id, id)`. Even if someone sends a
   category id from another company, the database rejects it.
4. **`organization_id` never changes.** A trigger blocks updates to it, so a row cannot be
   "moved" into another tenant.
5. **Workflows are database functions (RPC).** Actions that touch several tables (create
   organization, accept invite, check-out/check-in, approve disposal) are Postgres
   functions. They run as one transaction (all-or-nothing) and check permissions inside.
6. **History is never deleted.** Assignments, maintenance, disposals and audit logs are
   append-only records. Assets are "disposed", not deleted.
7. All primary keys are `uuid` (`gen_random_uuid()`), all tables have `created_at`
   (`timestamptz default now()`), mutable tables have `updated_at` (auto-updated by trigger).

## 2. Enumerated types

| Enum | Values |
|---|---|
| `org_role` | `owner`, `admin`, `asset_manager`, `staff`, `viewer`, `auditor` |
| `member_status` | `active`, `suspended` |
| `invitation_status` | `pending`, `accepted`, `revoked`, `expired` |
| `asset_status` | `available`, `in_use`, `under_maintenance`, `damaged`, `lost`, `disposed` (added 2026-12-22 as `broken`, renamed `damaged` 2026-12-23: set by hand, also on held assets) |
| `custom_field_type` | `text`, `number`, `date`, `boolean`, `select` |
| `maintenance_type` | `scheduled`, `repair` |
| `maintenance_status` | `scheduled`, `in_progress`, `completed`, `cancelled` |
| `disposal_method` | `sold`, `donated`, `recycled`, `scrapped`, `written_off` |
| `disposal_status` | `pending`, `approved`, `rejected`, `completed`, `cancelled` |
| `request_type` | `new_asset`, `repair`, `return`, `other` |
| `request_status` | `pending`, `approved`, `rejected`, `fulfilled`, `cancelled` |

## 3. Tables

Legend: **PK** primary key, **FK** foreign key, **UK** unique. `org` = `organization_id`.

### 3.1 `profiles` — one row per user (mirror of `auth.users`)
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK**, FK → `auth.users.id` (on delete cascade) |
| full_name | text | |
| email | text | copied from auth.users (used for display & invite matching) |
| avatar_url | text | nullable |
| created_at, updated_at | timestamptz | |

Created automatically by a trigger on `auth.users` insert (sign-up). Not tenant-scoped
(a person can belong to several companies).

### 3.2 `organizations` — a tenant (company)
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| name | text | not null |
| slug | text | **UK**, URL-friendly name |
| asset_tag_prefix | text | default `'AST'` → tags like `AST-00001` |
| next_asset_number | integer | default 1, counter for asset tags |
| currency | char(3) | default `'MYR'` (changeable at onboarding) |
| brand_color | text | default `'#2563eb'`, `#rrggbb`; colour of the fractal glass design on the landing / login pages (added 2026-12-09) |
| created_by | uuid | FK → profiles |
| created_at, updated_at | timestamptz | |

### 3.3 `organization_members` — who belongs to which company, with which role
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id | uuid | FK → organizations (cascade) |
| user_id | uuid | FK → profiles (cascade) |
| role | org_role | not null |
| status | member_status | default `active` |
| department_id | uuid | nullable, composite FK → departments |
| job_title | text | nullable |
| invited_by | uuid | FK → profiles, nullable |
| created_at, updated_at | timestamptz | |

**UK** `(organization_id, user_id)`. Rule (trigger): an organization must always keep at
least one active `owner`.

### 3.4 `invitations`
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id | uuid | FK → organizations |
| email | citext/text (lower-case) | invitee e-mail |
| role | org_role | role given on acceptance (Admins cannot invite Owners) |
| token | text | **UK**, random secret in the invite link |
| status | invitation_status | default `pending` |
| invited_by | uuid | FK → profiles |
| expires_at | timestamptz | default now() + 7 days |
| accepted_at | timestamptz | nullable |
| created_at | timestamptz | |

Partial **UK** `(organization_id, email) where status = 'pending'`.

### 3.4b `access_requests` — old sign-up approvals (kept for history)
> **2026-12-18:** self sign-up no longer needs approval (migration `20261218090000_self_signup_no_approval.sql`).
> `join_company()` makes the new account a **Staff** member at once and notifies the Administrators
> ("New user joined"). The table stays for history and for *rejected* people, who cannot join again.

Removed 2026-12-11, restored 2026-12-14 (migration `20261214090000_signup_approval_notifications.sql`).
Anyone may sign up on `/signup`. The account is created **already confirmed** by the server (no
e-mail step) and has NO access until an Owner/Admin approves it and chooses the role.

| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id | uuid | FK → organizations |
| user_id | uuid | FK → profiles; **UK** with org (one request per person) |
| full_name, email | text | copied at sign-up (Admins cannot read non-members' profiles) |
| status | access_request_status | `pending` / `approved` / `rejected` (rejected stays rejected) |
| approved_role | org_role | role chosen on approval |
| decided_by, decided_at | uuid / timestamptz | who decided, when |
| created_at | timestamptz | |

Clients may only SELECT (own request, or all for Owner/Admin); changes go through
`request_access()` and `decide_access_request()`.

### 3.4c `notifications` — important messages per user (the bell)
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id, user_id | uuid | composite FK → organization_members (cascade: removed member → their notifications go) |
| kind | notification_kind | `access_request`, `disposal_pending`, `disposal_approved`, `disposal_rejected`, `message`, `role_request`, `role_request_decided`, `employee_registered` |
| title, body | text | the message |
| link | text | page to open (e.g. `/disposals/<id>`) |
| source_id | uuid | the access / disposal request it is about |
| created_at | timestamptz | |
| read_at | timestamptz | NULL = unread (counted on the bell) |
| archived_at | timestamptz | NULL = in the inbox |

Written ONLY by database functions (triggers `notify_access_request`, `notify_disposal`, `notify_role_request`;
RPCs `send_message`, `register_my_employee`). Users SELECT / DELETE their
own rows and may UPDATE only `read_at` and `archived_at`. When a request is handled, its "please
act" notifications are archived automatically.

### 3.4d `role_requests` — a member asks for another role
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id, user_id | uuid | composite FK → organization_members (cascade) |
| role_before | org_role | role when asking |
| requested_role | org_role | never `owner`; must differ from `role_before` |
| reason | text | optional, max 500 |
| status | access_request_status | `pending` → `approved` / `rejected`; ONE pending per member (partial unique index) |
| decided_by, decided_at, decision_note | | who decided, when, optional note shown to the member |
| created_at | timestamptz | |

Read-only for clients (own requests, or all for Owner/Admin); changed only by `request_role()` and
`decide_role_request()`. Brands also got `logo_path` (private Storage bucket `brand-logos`, 1 MB, PNG/JPG/WebP).

### 3.5 `departments`
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id | uuid | FK |
| name | text | **UK** with org |
| code | text | nullable short code (e.g. `FIN`) |
| head_user_id | uuid | nullable; composite FK `(organization_id, head_user_id)` → organization_members, `on delete set null` *(Phase 2: guarantees the head is a member of the same organization)* |
| is_active | boolean | default true |
| created_at, updated_at | timestamptz | |

### 3.6 `locations` (hierarchical: Building → Floor → Room)
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id | uuid | FK |
| parent_id | uuid | nullable, composite FK → locations (self) |
| name | text | **UK** with (org, parent), case-insensitive, `nulls not distinct` (two top-level locations can't share a name) |
| address | text | nullable |
| is_active | boolean | default true |
| created_at, updated_at | timestamptz | |

### 3.7 `asset_categories`
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id | uuid | FK |
| name | text | **UK** with org (e.g. Laptop, Vehicle, Furniture) |
| code | text | nullable (e.g. `LAP`, `VEH`) |
| description | text | nullable |
| useful_life_months | integer | nullable (for reporting/depreciation later) |
| is_active | boolean | default true |
| created_at, updated_at | timestamptz | |

### 3.8 `custom_field_definitions` — per-category extra fields
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id | uuid | FK |
| category_id | uuid | composite FK → asset_categories (cascade) |
| field_key | text | machine key, e.g. `plate_number`; **UK** with category |
| label | text | display label, e.g. "Plate Number" |
| field_type | custom_field_type | text / number / date / boolean / select |
| options | jsonb | for `select`: `["Windows","macOS","Linux"]` |
| is_required | boolean | default false |
| sort_order | integer | default 0 |
| is_active | boolean | default true |
| created_at, updated_at | timestamptz | |

Example: Vehicle → `plate_number` (text), `road_tax_expiry` (date).

*Implemented in Phase 2:* names/codes are unique per organization ignoring case; `field_key`
is derived from the label and, like `field_type` and `category_id`, cannot be changed after
creation (no UPDATE privilege); a trigger `prevent_location_cycle()` stops location loops;
a location with children cannot be deleted (`on delete restrict`).
Laptop → `os` (select), `ram_gb` (number).

### 3.9 `assets` — the asset register
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id | uuid | FK |
| asset_tag | text | auto-generated by trigger (`AST-00001`); **UK** with org |
| name | text | not null |
| category_id | uuid | composite FK → asset_categories |
| department_id | uuid | nullable, composite FK → departments |
| location_id | uuid | nullable, composite FK → locations |
| status | asset_status | default `available` |
| assigned_employee_id | uuid | nullable, composite FK → employees. Current holder; only `relocate_asset()` changes it. *(Phase 3b replaced `assigned_to` → login, because most holders have no login.)* |
| brand_id, model_id | uuid | nullable; model must belong to the brand: FK `(organization_id, brand_id, model_id)` → models |
| old_tag | text | nullable; the company's own / previous tag (not unique) |
| purchase_date | date | nullable |
| purchase_cost | numeric(14,2) | nullable, ≥ 0 |
| supplier | text | nullable |
| warranty_expiry | date | nullable |
| serial_number | text | nullable |
| photo_path | text | nullable, path in Storage bucket `asset-files` |
| notes | text | nullable |
| custom_fields | jsonb | default `{}`; values keyed by `field_key`, e.g. `{"plate_number":"WXY 1234","road_tax_expiry":"2027-03-01"}` |
| created_by, updated_by | uuid | FK → profiles |
| created_at, updated_at | timestamptz | |

Implemented in Phase 3 (`20261207090000_phase3_assets.sql`). CHECKs: "in use" needs a holder,
a held asset is never "available", cost ≥ 0, `custom_fields` is a JSON object.

Indexes: `(organization_id, status)`, `(organization_id, category_id)`,
`(organization_id, department_id)`, `(organization_id, assigned_to)`,
`(organization_id, warranty_expiry)`, trigram index on `name`/`asset_tag`/`serial_number`
for search. Custom field values are validated against definitions by Zod in the app.

### 3.9b Added in Phase 3b
- `asset_categories.section` (enum `asset_section`: it, vehicle, machinery, furniture, office_equipment).
- `brands` (name unique per org; `sections asset_section[]`, at least one: the sections whose asset form offers the brand) and `models` (brand_id, name unique per brand;
  `unique (organization_id, brand_id, id)` for the assets FK).
- `employees` (full_name, staff_no unique per org, email, phone, job_title, department, location,
  optional `user_id` → organization_members, is_active). Staff only read their own row.
- `asset_movements` (asset, moved_at, from/to employee, from/to location, reason, moved_by):
  append-only history written by `relocate_asset()`; this replaces the planned
  `asset_assignments` table (§3.11).

### 3.10 `asset_documents` — files attached to an asset (invoice, manual, warranty card)
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id | uuid | FK |
| asset_id | uuid | composite FK → assets (cascade) |
| file_path | text | Storage path |
| file_name | text | original name |
| mime_type | text | |
| size_bytes | bigint | |
| uploaded_by | uuid | FK → profiles |
| created_at | timestamptz | |

### 3.11 `asset_assignments` — check-out / check-in history
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id | uuid | FK |
| asset_id | uuid | composite FK → assets |
| assigned_to | uuid | FK → profiles (must be a member of the org — checked in RPC) |
| assigned_by | uuid | FK → profiles |
| checked_out_at | timestamptz | default now() |
| expected_return_date | date | nullable |
| checkout_condition, checkout_notes | text | nullable |
| checked_in_at | timestamptz | null = still assigned |
| checked_in_by | uuid | nullable |
| checkin_condition, checkin_notes | text | nullable |
| created_at | timestamptz | |

Partial **UK** `(asset_id) where checked_in_at is null` → an asset can only have
**one active assignment** at a time.

### 3.12 `maintenance_records`
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id | uuid | FK |
| asset_id | uuid | composite FK → assets |
| type | maintenance_type | scheduled / repair |
| status | maintenance_status | default `scheduled` |
| title | text | e.g. "Annual service" |
| description | text | nullable |
| vendor | text | nullable |
| cost | numeric(14,2) | nullable, ≥ 0 |
| scheduled_date | date | nullable; **required for `scheduled`** (CHECK) |
| started_on | date | nullable |
| completed_on | date | nullable; **required when `completed`**, ≥ started_on (CHECK) |
| next_due_date | date | nullable (service reminder on the Maintenance page) |
| created_by, updated_by | uuid | FK → profiles (trigger, from the login) |
| created_at, updated_at | timestamptz | |

*Built in Phase 5* (`20261208120000_phase5_maintenance.sql`). Trigger
`sync_asset_maintenance_status`: when a record enters `in_progress` the asset becomes
`under_maintenance`; when the last in-progress record ends (completed / cancelled / deleted) it
goes back to `in_use` if an employee holds it, else `available`. A `damaged` asset also goes to
`under_maintenance` when a repair starts (migrations `20261222090100_broken_status_rules.sql`,
`20261223090000_rename_broken_to_damaged.sql`).
Lost and disposed assets keep their status. Trigger `check_maintenance_asset` refuses new records for disposed assets.
`asset_id` cannot be changed on update.

### 3.13 `disposal_requests` — request → approve → disposed
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id | uuid | FK |
| asset_id | uuid | composite FK → assets (cascade: only when the asset record is deleted as a mistake) |
| method | disposal_method | sold / donated / recycled / scrapped / written_off |
| reason | text | not null, 1–1000 chars |
| estimated_value | numeric(14,2) | nullable, ≥ 0 |
| requested_by | uuid | FK → profiles |
| status | disposal_status | default `pending` |
| reviewed_by | uuid | nullable; **must differ from requested_by** (CHECK, separation of duties) |
| reviewed_at | timestamptz | nullable |
| review_notes | text | nullable (required to reject, checked in `review_disposal`) |
| disposed_on | date | required when `completed` (CHECK) |
| disposal_value | numeric(14,2) | nullable, actual amount received |
| disposal_notes | text | nullable (buyer, receipt / certificate no.) |
| completed_by, cancelled_by | uuid | FK → profiles |
| created_at, updated_at | timestamptz | |

Partial **UK** `(asset_id) where status in ('pending','approved')`: one open request per asset.

*Built in Phase 6* (`20261210090000_phase6_disposal.sql`). Clients can only SELECT; every change
goes through `request_disposal`, `review_disposal`, `complete_disposal`, `cancel_disposal`.
Completing sets the asset to `disposed` in the same transaction, cancels its open maintenance
jobs and, if an employee still holds it, records a last move "Returned for disposal" and clears
the holder. Trigger `guard_disposed_status` on assets: a new asset cannot start as `disposed`,
`disposed` is only reachable when a **completed** request exists, and a disposed asset never
changes status again.

### 3.14 `asset_requests` — members ask for an asset *(built 2026-12-17)*
Any member asks for an asset that is **open for requests** (`assets.requestable`, the tick on the
asset's Edit page, default off) **and** Available (in the store, no holder). An Administrator or ICT
Officer approves (the asset is handed to the requester's staff record with `relocate_asset()`, so it
shows in the relocation history) or rejects with a reason. Clients only read; RPCs
`request_asset`, `review_asset_request`, `cancel_asset_request`; lists via `requestable_assets()`
(harmless fields only, staff can't read the register) and `my_asset_requests()`.
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id | uuid | FK |
| asset_id | uuid | composite FK → assets |
| requested_by | uuid | FK → profiles (the login) |
| employee_id | uuid | composite FK → employees (the asset goes to this record) |
| reason | text | 1–500 chars |
| status | asset_request_status | `pending` / `approved` / `rejected` / `cancelled` |
| reviewed_by, reviewed_at, review_notes | | reviewer ≠ requester (CHECK) |
| cancelled_by | uuid | |
| created_at, updated_at | timestamptz | |

Only ONE `pending` request per asset (partial unique index): first come, first served.

### 3.14b `maintenance_photos` — photos of the work *(built 2026-12-21)*
Pictures of a maintenance job at three stages: **before** (condition / problem), **during** (work in
progress) and **after** (result). A visual record of the asset's condition, evidence that the work
was done, and a way to follow progress and quality. Migration `20261221090000_maintenance_photos.sql`.
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id | uuid | FK |
| maintenance_id | uuid | composite FK → maintenance_records (on delete cascade) |
| stage | maintenance_photo_stage | `before` / `during` / `after` |
| path | text | **UK**; file in bucket `asset-files`: `<org>/<asset>/maintenance/<job>/<file>.jpg` |
| created_by | uuid | FK → profiles, default `auth.uid()` (not writable by clients) |
| created_at | timestamptz | |

Trigger `check_maintenance_photo`: the path must be in the job's own folder, max 10 photos per stage.
Read = whoever can see the job (Staff: jobs of assets they hold). Add / move stage = Administrator,
ICT Officer. Delete = ICT Officer while the job is Scheduled / In progress; once Completed or
Cancelled the photos are **evidence** and only an Administrator may delete them. The same lock
applies to the files (RESTRICTIVE storage policy using `maintenance_file_deletable(path)`).
The browser shrinks photos (longest side 1600 px, JPG) before upload.

### 3.14c `asset_returns` — the holder sends an asset back to HQ *(built 2026-12-23)*
The person who holds an asset asks to return it and says why; an Administrator / ICT Officer confirms
when it is back. Migrations `20261223100000_asset_return_notification_kinds.sql` and
`20261223100100_asset_returns.sql`.
| Column | Type | Notes |
|---|---|---|
| id | uuid | **PK** |
| organization_id | uuid | FK |
| asset_id | uuid | composite FK → assets |
| requested_by | uuid | FK → profiles (the login who asked) |
| employee_id | uuid | composite FK → employees (the holder at that time) |
| reason | asset_return_reason | `repair` / `upgrade` / `not_needed` / `leaving` / `other` |
| details | text | optional, required for `other`; max 500 |
| status | asset_return_status | `pending` → `received` / `rejected` / `cancelled` |
| reviewed_by, reviewed_at, review_notes | | who confirmed / rejected (not the requester), when, why |
| cancelled_by | uuid | FK → profiles |
| created_at, updated_at | timestamptz | |

One pending return per asset (partial unique index). Clients only read (own rows, or Admin / ICT
Officer / Management / Auditor); changes go through `request_asset_return()` (holder only, asset In use
or Damaged), `review_asset_return()` (receive = `relocate_asset` to no holder + the chosen room, so it
is in the history; reason `repair` → status `damaged`) and `cancel_asset_return()`. `my_asset_returns()`
lists my returns with the asset's tag and name. Trigger `notify_asset_return` tells Admins / ICT
Officers about new returns and the person about the decision.

### 3.15 `audit_logs` — who changed what, when (append-only)
| Column | Type | Notes |
|---|---|---|
| id | bigint identity | **PK** |
| organization_id | uuid | FK |
| actor_id | uuid | `auth.uid()` at the time of change (nullable for system jobs) |
| action | text | `INSERT` / `UPDATE` / `DELETE` |
| table_name | text | e.g. `assets` |
| record_id | uuid | id of the changed row |
| old_data | jsonb | row before (UPDATE/DELETE) |
| new_data | jsonb | row after (INSERT/UPDATE) |
| changed_fields | text[] | only for UPDATE |
| created_at | timestamptz | |

Filled by one generic **trigger** attached to every business table, so nothing (not even a
buggy server action) can change data without being logged. Index
`(organization_id, created_at desc)` and `(table_name, record_id)`.

## 4. Database functions (RPC) and triggers

| Name | Type | Purpose |
|---|---|---|
| `handle_new_user()` | trigger on `auth.users` | creates the `profiles` row |
| `set_updated_at()` | trigger | keeps `updated_at` current |
| `prevent_org_change()` | trigger | blocks changing `organization_id` |
| `ensure_owner_remains()` | trigger on members | cannot remove/demote the last owner |
| `generate_asset_tag()` | trigger on assets insert | `prefix-00001` using a locked counter on `organizations` (safe with concurrent inserts) |
| `audit_trigger()` | trigger | writes `audit_logs` |
| `is_org_member(org)` | helper | true if current user is an **active** member |
| `has_org_role(org, roles[])` | helper | true if current user has one of the roles |
| `create_organization(name, …)` | RPC | creates org + Owner membership atomically |
| `accept_invitation(token)` | RPC | validates token/email/expiry, creates membership |
| `get_company_info()` | RPC (also anon) | company name, "set up?" and brand colour for logged-out pages |
| `check_out_asset(asset, user, …)` | RPC | inserts assignment, sets asset `in_use` + `assigned_to` |
| `check_in_asset(asset, …)` | RPC | closes assignment, sets asset `available`, clears `assigned_to` |
| `sync_asset_maintenance_status()` | trigger on maintenance_records | asset ↔ `under_maintenance` while a job is in progress |
| `check_maintenance_asset()` | trigger on maintenance_records insert | no new jobs for disposed assets |
| `request_disposal(asset, method, reason, estimated_value)` | RPC | Owner/Admin/ICT Officer asks; one open request per asset |
| `review_disposal(request, approve, notes)` | RPC | Owner/Admin approves/rejects (not own request; reject needs notes) |
| `complete_disposal(request, disposed_on, value, notes)` | RPC | Owner/Admin/ICT Officer: request completed + asset `disposed` |
| `cancel_disposal(request)` | RPC | requester or Owner/Admin cancels a pending/approved request |
| `guard_disposed_status()` | trigger on assets | `disposed` only via a completed request, and final |
| `asset_request_form(request)` | RPC (security definer) | data for the printable undertaking form (employee, asset, no cost); only the requester or Admin/ICT Officer |
| `join_company()` | RPC | a logged-in non-member joins as Staff (not if suspended or rejected); notifies Administrators |
| `request_access()` | RPC | old flow (before 2026-12-18): a non-member asks for access (pending request) |
| `decide_access_request(request, approve, role)` | RPC | Owner/Admin approves (creates membership) or rejects |
| `notify_access_request()` / `notify_disposal()` | triggers | write notifications; archive them once handled |
| `notify_roles()` / `notify_user()` / `archive_notifications()` | helpers (triggers only) | not callable from the app |
| `send_message(title, body, to_user, to_role)` | RPC | Owner/Admin writes to one person, one role or everyone (notifications) |
| `request_role(role, reason)` | RPC | a non-Administrator member asks for another role |
| `decide_role_request(request, approve, note)` | RPC | Owner/Admin approves (role changes) or declines; member is notified |
| `notify_role_request()` | trigger | role request → Administrators; decision → the member |
| `register_my_employee(name, job, department, location, phone)` | RPC | a member without a staff record creates their own (linked to the login) |

Helpers and RPCs are `SECURITY DEFINER` with `set search_path = ''`, and always check
`auth.uid()` themselves. `SECURITY DEFINER` on the helpers is needed so a policy on
`organization_members` can look up `organization_members` without infinite recursion.

## 5. Role permission matrix

5 roles. Labels shown in the app (database value in brackets): **Administrator** (`admin`), **ICT Officer** (`asset_manager`), **Staff** (`staff`),
**Management / Viewer** (`viewer`), **Auditor** (`auditor`). Viewer and Auditor are
read-only: they have no INSERT/UPDATE/DELETE policy on any table.
The old Owner role (`owner`) was merged into Administrator on 2026-12-17 (migration
`20261217090000_merge_owner_into_admin.sql`): the value stays in the enum type, but CHECK
constraints stop it from being stored, and every Administrator has the rights the Owner had.

| Action | Admin | ICT Officer | Staff | Viewer | Auditor |
|---|:-:|:-:|:-:|:-:|:-:|
| Edit organization settings | ✔ | | | | |
| Delete organization | ✔ | | | | |
| Create / suspend / remove users, change roles | ✔ | | | | |
| Manage master data and staff records (employees) | ✔ | ✔ | | | |
| View all assets (incl. purchase cost, supplier) | ✔ | ✔ | only assigned to them | ✔ | ✔ |
| View employees (who holds what) | ✔ | ✔ | own record | ✔ | ✔ |
| View relocation history | ✔ | ✔ | moves to them | | ✔ |
| Create / edit assets, upload files | ✔ | ✔ | | | |
| Assign / relocate | ✔ | ✔ | | | |
| Delete asset record (mistakes only) | ✔ | | | | |
| Maintenance records | ✔ | ✔ | view for own assets | view | view |
| Maintenance photos: add / move stage | ✔ | ✔ | view for own assets | view | view |
| Maintenance photos: delete | ✔ (always) | ✔ (open jobs only) | | | |
| View disposals | ✔ | ✔ | | ✔ | ✔ |
| Request / complete disposal | ✔ | ✔ | | | |
| Approve / reject disposal (not own request) | ✔ | | | | |
| Submit asset requests | ✔ | ✔ | ✔ | | |
| View audit log | ✔ | | | | ✔ |
| Dashboard / reports | ✔ | ✔ | own assets only | ✔ | ✔ |

## 6. RLS policies (per table)

Notation: `member(org)` = `is_org_member(organization_id)`;
`role(org, …)` = `has_org_role(organization_id, array[…])`;
`MGR` = `admin, asset_manager`; `ADM` = `admin` (old policies still list `owner` too, which never matches); `READ` = `MGR` + `viewer, auditor`
(assets and employees SELECT use `READ`; asset_movements SELECT uses `MGR` + `auditor`);
`me` = `(select auth.uid())`. RLS is **enabled on every table**; anything not allowed by a
policy is denied by default. Every INSERT/UPDATE policy has a `WITH CHECK` that repeats the
organization check, so users cannot write rows into an organization they are not in.

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| profiles | `id = me` OR shares any organization with me | — (trigger) | `id = me` | — |
| organizations | `member(id)` | — (RPC `create_organization`) | `role(id, ADM)` | `role(id, ADM)` |
| organization_members | `member(org)` | — (RPCs only) | `role(org, ADM)` | `role(org, ADM)` OR `user_id = me` (leave); last-Administrator trigger |
| invitations | `role(org, ADM)` | `role(org, ADM)` (CHECK: never `owner`) | `role(org, ADM)` (revoke) | `role(org, ADM)` |
| departments, locations, asset_categories, custom_field_definitions | `member(org)` | `role(org, MGR)` | `role(org, MGR)` | `role(org, MGR)` |
| assets | `role(org, MGR)` OR (`member(org)` AND `assigned_to = me`) | `role(org, MGR)` | `role(org, MGR)` | `role(org, ADM)` |
| asset_documents | `role(org, MGR)` OR asset is assigned to me | `role(org, MGR)` | `role(org, MGR)` | `role(org, MGR)` |
| asset_assignments | `role(org, MGR)` OR `assigned_to = me` | — (RPC) | — (RPC) | — (history kept) |
| maintenance_records | `member(org)` AND the asset is visible to me (assets policy: `READ`, or staff holding it) | `role(org, MGR)` | `role(org, MGR)` | `role(org, ADM)` |
| disposal_requests | `role(org, READ)` | — (RPC `request_disposal`) | — (RPCs `review_disposal`, `complete_disposal`, `cancel_disposal`) | — |
| asset_requests | `requested_by = me` OR `role(org, MGR + viewer, auditor)` | — (RPC `request_asset`) | — (RPCs review / cancel) | — |
| audit_logs | `role(org, ADM)` | — (trigger only) | — | — |

### Storage (`asset-files` bucket, **private**)
Path convention: `{organization_id}/{asset_id}/{file}`.
- SELECT: the asset in folder 2 is visible to me through the `assets` RLS policy (staff only
  see files of their own assets).
- INSERT / UPDATE / DELETE: `has_org_role(folder1::uuid, MGR)`.
- Files are shown with short-lived **signed URLs**, never public links.

### How RLS will be tested
pgTAP tests in `supabase/tests/` (run with `supabase test db`) that create two
organizations with users of each role, then assert for example:
- a user of Org A sees **0** rows of Org B in every table;
- Staff sees only their assigned assets and cannot insert assets;
- an Asset Manager cannot approve a disposal; an Admin cannot approve their own request;
- inserting an asset with a category id from Org B fails (composite FK);
- updating `organization_id` fails; nobody can insert/update `audit_logs` directly.

## 7. Decisions (approved)
1. Master data is managed by Owner, Admin and Asset Manager.
2. `asset_requests` lets any member ask for an asset that is open for requests (built 2026-12-17).
3. Supplier / vendor are free-text columns (no separate table).
4. Default currency `MYR`, editable per organization.
5. Asset tags use one counter per organization: `{prefix}-00001` (prefix editable, default `AST`).
6. Disposals are approved by Owner/Admin only, never by the person who requested them.
