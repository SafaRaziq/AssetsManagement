-- =============================================================================
-- Phase 5: maintenance records
--   One row per service or repair job of an asset: what was done, by which
--   vendor, how much it cost and when. Two kinds of job:
--     scheduled  planned service (e.g. "Annual service", "Car 10,000 km service")
--     repair     something broke (e.g. "Keyboard replacement")
--   A job goes through: scheduled -> in_progress -> completed (or cancelled).
--
-- The asset's status follows the job automatically (trigger below):
--   a job is In progress            -> asset becomes "Under maintenance"
--   the last in-progress job ends   -> asset goes back to "In use" (it has a
--                                      holder) or "Available" (in the store)
--
-- Who may do what (docs/DATABASE_DESIGN.md §5):
--   read:   everyone who can see the asset (managers, viewers, auditors, and
--           staff for the assets they hold) -- the assets RLS policy decides
--   write:  Owner, Admin, ICT Officer (asset_manager)
--   delete: Owner, Admin (for records entered by mistake; otherwise "Cancelled")
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Enumerated types
-- -----------------------------------------------------------------------------
create type public.maintenance_type as enum ('scheduled', 'repair');
create type public.maintenance_status as enum ('scheduled', 'in_progress', 'completed', 'cancelled');

-- -----------------------------------------------------------------------------
-- 2. The table
-- -----------------------------------------------------------------------------
create table public.maintenance_records (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  asset_id         uuid not null,
  type             public.maintenance_type not null default 'repair',
  status           public.maintenance_status not null default 'scheduled',
  title            text not null check (char_length(btrim(title)) between 1 and 200),
  description      text check (description is null or char_length(description) <= 2000),
  vendor           text check (vendor is null or char_length(vendor) <= 200),
  cost             numeric(14, 2) check (cost is null or cost >= 0),
  scheduled_date   date,  -- planned day (needed for scheduled jobs)
  started_on       date,  -- day the work started
  completed_on     date,  -- day the work finished (needed when completed)
  next_due_date    date,  -- when the next service is due (reminder)
  created_by       uuid references public.profiles (id) on delete set null,
  updated_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  unique (organization_id, id),
  -- The asset must be in the same organization. Records disappear only when the
  -- asset record itself is deleted (a mistake); real assets are disposed instead.
  foreign key (organization_id, asset_id) references public.assets (organization_id, id) on delete cascade,

  -- Every expression below is always true or false, never NULL (a NULL CHECK passes!).
  constraint maintenance_scheduled_needs_date check (type <> 'scheduled' or scheduled_date is not null),
  constraint maintenance_completed_needs_date check (status <> 'completed' or completed_on is not null),
  constraint maintenance_dates_in_order check (
    completed_on is null or started_on is null or completed_on >= started_on
  )
);

comment on table public.maintenance_records is 'Services and repairs of assets (Phase 5).';

create index maintenance_asset_idx on public.maintenance_records (organization_id, asset_id, created_at desc);
create index maintenance_status_idx on public.maintenance_records (organization_id, status);
create index maintenance_due_idx on public.maintenance_records (organization_id, next_due_date);

-- -----------------------------------------------------------------------------
-- 3. Triggers
-- -----------------------------------------------------------------------------
create trigger set_updated_at before update on public.maintenance_records
  for each row execute function public.set_updated_at();
create trigger prevent_org_change before update on public.maintenance_records
  for each row execute function public.prevent_org_change();
-- created_by / updated_by from the login. The Phase 3 function only fills in the
-- columns created_by and updated_by, so it works for this table too.
create trigger set_user_columns before insert or update on public.maintenance_records
  for each row execute function public.set_asset_user_columns();

-- 3.1 A disposed asset is gone: no new maintenance jobs for it.
create or replace function public.check_maintenance_asset()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.assets a where a.id = new.asset_id and a.status = 'disposed') then
    raise exception 'A disposed asset cannot get new maintenance records';
  end if;
  return new;
end;
$$;

create trigger check_maintenance_asset before insert on public.maintenance_records
  for each row execute function public.check_maintenance_asset();

-- 3.2 Keep the asset's status in step with its jobs.
--     Runs only when a job enters or leaves "in_progress". It runs with the
--     rights of the user (not SECURITY DEFINER): only managers can write
--     maintenance records, and managers may update assets anyway.
create or replace function public.sync_asset_maintenance_status()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_asset_id uuid;
begin
  -- Nothing to do unless the job is, or was, in progress.
  if not ((tg_op <> 'INSERT' and old.status = 'in_progress')
          or (tg_op <> 'DELETE' and new.status = 'in_progress')) then
    return null;
  end if;

  v_asset_id := case when tg_op = 'DELETE' then old.asset_id else new.asset_id end;

  if exists (select 1 from public.maintenance_records m
             where m.asset_id = v_asset_id and m.status = 'in_progress') then
    -- At least one job is running: the asset is in the workshop.
    -- (Lost and disposed assets keep their status.)
    update public.assets
       set status = 'under_maintenance'
     where id = v_asset_id and status in ('available', 'in_use');
  else
    -- No job running any more: back to normal. Someone holds it -> In use.
    update public.assets
       set status = case when assigned_employee_id is null then 'available'::public.asset_status
                         else 'in_use'::public.asset_status end
     where id = v_asset_id and status = 'under_maintenance';
  end if;
  return null;  -- AFTER trigger: the return value is ignored
end;
$$;

create trigger sync_asset_maintenance_status
  after insert or update of status or delete on public.maintenance_records
  for each row execute function public.sync_asset_maintenance_status();

revoke execute on function public.check_maintenance_asset() from public, anon, authenticated;
revoke execute on function public.sync_asset_maintenance_status() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. Privileges (first gate). Not granted: id, created_by/updated_by (trigger),
--    timestamps, and on UPDATE also organization_id and asset_id (a job never
--    moves to another asset).
-- -----------------------------------------------------------------------------
revoke all on public.maintenance_records from anon, authenticated;

grant select, delete on public.maintenance_records to authenticated;
grant insert (organization_id, asset_id, type, status, title, description, vendor, cost,
              scheduled_date, started_on, completed_on, next_due_date)
  on public.maintenance_records to authenticated;
grant update (type, status, title, description, vendor, cost,
              scheduled_date, started_on, completed_on, next_due_date)
  on public.maintenance_records to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Row Level Security (second gate)
-- -----------------------------------------------------------------------------
alter table public.maintenance_records enable row level security;

-- You see the jobs of every asset you can see. The sub-query on assets runs
-- with YOUR rights, so the assets policy decides: managers, viewers and auditors
-- see all assets, staff only the ones they hold. (Columns are qualified:
-- "maintenance_records.asset_id", never a bare name.)
create policy "maintenance: visible with the asset"
  on public.maintenance_records for select to authenticated
  using (
    public.is_org_member(organization_id)
    and exists (
      select 1 from public.assets a
      where a.organization_id = maintenance_records.organization_id
        and a.id = maintenance_records.asset_id
    )
  );

create policy "maintenance: managers can create"
  on public.maintenance_records for insert to authenticated
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));

create policy "maintenance: managers can update"
  on public.maintenance_records for update to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]))
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));

create policy "maintenance: owners and admins can delete"
  on public.maintenance_records for delete to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[]));
