# Phase 5 — Maintenance records

Every service or repair of an asset is recorded: what was done, by which vendor or
workshop, what it cost and when. Two kinds of job:

- **Repair** — something broke (e.g. "Keyboard replacement").
- **Scheduled service** — planned in advance (e.g. "Annual service", "40,000 km service").

A job goes through **Scheduled → In progress → Completed** (or **Cancelled**).

## What was built
| Feature | Where |
|---|---|
| Maintenance page: 4 numbers, "Service due" reminders, records with tabs (Open / Completed / Cancelled / All) and a type filter | `app/(app)/maintenance/page.tsx` |
| New record (from the Maintenance page, from an asset's page, or from a reminder) | `app/(app)/maintenance/new/page.tsx` |
| Edit a record (e.g. set it to Completed and fill in the cost) | `app/(app)/maintenance/[id]/edit/page.tsx` |
| The form: shows only the date fields that fit the type and status | `components/maintenance/maintenance-form.tsx` |
| The records table + status badge (used on both pages) | `components/maintenance/maintenance-table.tsx` |
| "Maintenance" card with **Add maintenance** on every asset page | `app/(app)/assets/[id]/page.tsx` |
| Server Actions: save (create + edit), delete | `app/(app)/maintenance/actions.ts` |
| Labels, colours, helpers / form validation (Zod) | `lib/maintenance.ts`, `lib/validations/maintenance.ts` |
| Database | `supabase/migrations/20261208120000_phase5_maintenance.sql` |
| Tests (33 checks) | `supabase/tests/database/07_maintenance.test.sql` |
| Demo records (7 jobs) | `scripts/load-demo-data.mjs` (`npm run db:demo`) |

## Key ideas to explain
- **The asset status follows the job automatically.** A database trigger
  (`sync_asset_maintenance_status`) runs whenever a job enters or leaves *In progress*:
  - a job starts → the asset becomes **Under maintenance**;
  - the last running job ends (completed, cancelled or deleted) → the asset goes back to
    **In use** if an employee holds it, otherwise **Available**;
  - **Lost** and **Disposed** assets keep their status.
  Because this is in the database, the status is always right, whatever page or script changed
  the job.
- **Rules are checked twice.** The form (Zod) gives friendly messages; the table has CHECK
  constraints that refuse wrong data anyway: a scheduled service needs a planned date, a completed
  job needs a finish date, a job can't finish before it started, the cost can't be negative.
  A disposed asset can't get new jobs (trigger `check_maintenance_asset`).
- **Who sees a job = who sees the asset.** The SELECT policy only asks "can you see this asset?"
  (`exists (select 1 from assets …)`). That sub-query runs with the user's own rights, so the
  assets policy decides: managers, Management/Viewer and Auditor see all jobs, Staff only the
  jobs of the assets they hold. One rule, no copy of the role logic.
- **A record never moves to another asset.** `asset_id` has no UPDATE privilege.
- **Mistakes vs. history.** Only Administrators can delete a record (for typing mistakes);
  a job that really happened but was not done is set to **Cancelled**, so the history stays.
- **Service reminders.** When a job is saved with a *Next service due* date, the Maintenance
  page shows it under **Service due** from 30 days before that date (red when overdue). Only the
  newest job of each asset that has such a date counts, and nothing is shown while a job for
  that asset is already open. **Schedule service** opens the form
  for that asset, already set to *Scheduled service*.

## Data flow: a laptop goes for repair
1. ICT Officer opens the laptop's page → **Add maintenance**.
2. Fills in "Keyboard replacement", vendor, status **In progress** → *Save*.
3. Server Action `saveMaintenance` checks the role, validates with Zod and inserts the row.
4. In the same transaction the trigger sets the laptop to **Under maintenance**; the asset list,
   the dashboard chart and the asset page all show it.
5. When the laptop comes back: **Edit** → status **Completed**, finish date, cost → *Save*.
   The trigger puts the laptop back to **In use** (it still belongs to its holder).

## Who can do what
| | Admin (Owner) | Admin | ICT Officer | Staff | Management / Viewer | Auditor |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| See the Maintenance page | ✔ | ✔ | ✔ | | ✔ | ✔ |
| See jobs on an asset page | ✔ | ✔ | ✔ | own assets | ✔ | ✔ |
| Create / update jobs | ✔ | ✔ | ✔ | | | |
| Delete a job (mistakes only) | ✔ | ✔ | | | | |

## How it was tested
- `npm run db:test:remote`: 194/194 pgTAP checks (33 new): table rules, automatic status
  (two jobs at once, cancel, delete, lost asset), each role's access, another organization.
- Browser (Playwright, 22 checks): ICT Officer creates a job from the asset page (asset →
  Under maintenance), completes it (asset → Available), server-side validation; viewer read-only
  with 404 on the form; staff sees only their own laptop's jobs and no Maintenance menu.
