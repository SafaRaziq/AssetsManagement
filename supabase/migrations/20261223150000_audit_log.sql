-- =============================================================================
-- Phase 10: Audit log (who changed what, when)
--
-- * ONE table, audit_log. Rows are written ONLY by the trigger function
--   audit_row_change(), which is attached to every important table below.
--   Nobody (not even an Administrator) can add, edit or delete a row by hand:
--   there is no INSERT/UPDATE/DELETE grant, and a guard trigger refuses changes.
-- * Who may READ it: Administrators and Auditors (RLS policy).
-- * For an UPDATE only the fields that really changed are saved (old + new
--   value). For INSERT the new values, for DELETE the old values are saved.
-- * Not saved: technical fields (id, created_at, updated_at, ...), invitation
--   tokens and the asset number counter. Passwords are never in these tables
--   (Supabase Auth keeps them), so they can never reach the log.
-- =============================================================================

create table public.audit_log (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  occurred_at timestamptz not null default now(),
  -- Who did it. A copy of the name and role is kept, so the line stays readable
  -- even after the person is removed. NULL = done by the system (a script or
  -- the database itself), shown as "System".
  actor_id uuid,
  actor_name text,
  actor_role text,
  action text not null check (action in ('insert', 'update', 'delete')),
  table_name text not null,
  record_id uuid,
  -- Short readable name of the changed row, e.g. "AST-00016 · Perodua Bezza".
  record_label text,
  -- The asset this change is about (also for maintenance, requests, disposals),
  -- so the asset page can show its own change history. No foreign key on
  -- purpose: the history must stay when the asset is deleted.
  asset_id uuid,
  old_values jsonb,
  new_values jsonb
);

comment on table public.audit_log is
  'Phase 10: who changed what, when. Written only by the audit_row_change() trigger; read by Administrators and Auditors; can never be changed.';

create index audit_log_org_time_idx on public.audit_log (organization_id, occurred_at desc);
create index audit_log_asset_idx on public.audit_log (asset_id, occurred_at desc) where asset_id is not null;
create index audit_log_actor_idx on public.audit_log (organization_id, actor_id);

-- Privileges: read only. (The trigger function writes as its owner.)
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;

alter table public.audit_log enable row level security;

create policy "audit_log: administrators and auditors read"
  on public.audit_log for select to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'auditor']::public.org_role[]));

-- -----------------------------------------------------------------------------
-- Guard: the log can never be edited or deleted. The only exception is when the
-- whole company is deleted (then its log goes with it, by the foreign key).
-- -----------------------------------------------------------------------------
create or replace function public.audit_log_read_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE'
     and not exists (select 1 from public.organizations o where o.id = old.organization_id) then
    return old; -- the company itself is being deleted
  end if;
  raise exception 'The audit log cannot be changed or deleted' using errcode = '42501';
end;
$$;

create trigger audit_log_read_only
  before update or delete on public.audit_log
  for each row execute function public.audit_log_read_only();

-- -----------------------------------------------------------------------------
-- The trigger function that writes one audit line per changed row.
-- -----------------------------------------------------------------------------
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- The row as JSON (old row for UPDATE/DELETE, new row for INSERT/UPDATE).
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(to_jsonb(new), to_jsonb(old));
  -- Fields that are never worth logging (technical, or secret like the token).
  c_skip constant text[] := array['id', 'organization_id', 'created_at', 'updated_at',
                                  'created_by', 'updated_by', 'token', 'next_asset_number'];
  v_actor uuid := (select auth.uid());
  v_org uuid;
  v_asset uuid;
  v_label text;
  v_key text;
  v_old_changed jsonb := '{}'::jsonb;
  v_new_changed jsonb := '{}'::jsonb;
begin
  -- Which company the row belongs to.
  v_org := case when tg_table_name = 'organizations' then (v_row->>'id')::uuid
                else (v_row->>'organization_id')::uuid end;

  -- The company is being deleted (its rows go with it): nothing to keep.
  if not exists (select 1 from public.organizations o where o.id = v_org) then
    return null;
  end if;

  if tg_op = 'UPDATE' then
    -- Keep only the fields whose value really changed.
    for v_key in select jsonb_object_keys(v_new) loop
      if not (v_key = any (c_skip)) and (v_old -> v_key) is distinct from (v_new -> v_key) then
        v_old_changed := v_old_changed || jsonb_build_object(v_key, v_old -> v_key);
        v_new_changed := v_new_changed || jsonb_build_object(v_key, v_new -> v_key);
      end if;
    end loop;
    if v_new_changed = '{}'::jsonb then
      return null; -- only technical fields changed (e.g. the asset number counter)
    end if;
    v_old := v_old_changed;
    v_new := v_new_changed;
  else
    v_old := v_old - c_skip;
    v_new := v_new - c_skip;
  end if;

  -- The asset this change is about (if any).
  v_asset := case
    when tg_table_name = 'assets' then (v_row->>'id')::uuid
    when tg_table_name = 'maintenance_photos' then
      (select m.asset_id from public.maintenance_records m where m.id = (v_row->>'maintenance_id')::uuid)
    else (v_row->>'asset_id')::uuid
  end;

  -- A short readable name for the row.
  v_label := case tg_table_name
    when 'assets' then concat_ws(' · ', v_row->>'asset_tag', v_row->>'name')
    when 'employees' then concat_ws(' · ', v_row->>'staff_no', v_row->>'full_name')
    when 'custom_field_definitions' then v_row->>'label'
    when 'models' then concat_ws(' ', (select b.name from public.brands b where b.id = (v_row->>'brand_id')::uuid), v_row->>'name')
    when 'organization_members' then public.display_name((v_row->>'user_id')::uuid)
    when 'role_requests' then public.display_name((v_row->>'user_id')::uuid)
    when 'invitations' then v_row->>'email'
    when 'maintenance_records' then concat_ws(' · ',
      (select a.asset_tag from public.assets a where a.id = v_asset), v_row->>'title')
    when 'maintenance_photos' then concat_ws(' · ',
      (select a.asset_tag from public.assets a where a.id = v_asset), (v_row->>'stage') || ' photo')
    else coalesce(v_row->>'name',
      (select concat_ws(' · ', a.asset_tag, a.name) from public.assets a where a.id = v_asset))
  end;

  insert into public.audit_log
    (organization_id, actor_id, actor_name, actor_role, action, table_name,
     record_id, record_label, asset_id, old_values, new_values)
  values
    (v_org, v_actor,
     case when v_actor is not null then public.display_name(v_actor) end,
     (select m.role::text from public.organization_members m
       where m.organization_id = v_org and m.user_id = v_actor limit 1),
     lower(tg_op), tg_table_name, (v_row->>'id')::uuid, v_label, v_asset, v_old, v_new);

  return null; -- AFTER trigger: the return value is ignored
end;
$$;

revoke all on function public.audit_row_change() from public, anon, authenticated;
revoke all on function public.audit_log_read_only() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Attach the trigger to the tables that matter (18 tables).
-- Not logged: notifications (messages only), asset_movements (already a
-- history), access_requests (old), profiles (login names, not company data).
-- -----------------------------------------------------------------------------
-- Company and users
create trigger audit_organizations after insert or update or delete on public.organizations
  for each row execute function public.audit_row_change();
create trigger audit_organization_members after insert or update or delete on public.organization_members
  for each row execute function public.audit_row_change();
create trigger audit_invitations after insert or update or delete on public.invitations
  for each row execute function public.audit_row_change();
create trigger audit_role_requests after insert or update or delete on public.role_requests
  for each row execute function public.audit_row_change();
-- Master data
create trigger audit_departments after insert or update or delete on public.departments
  for each row execute function public.audit_row_change();
create trigger audit_locations after insert or update or delete on public.locations
  for each row execute function public.audit_row_change();
create trigger audit_asset_categories after insert or update or delete on public.asset_categories
  for each row execute function public.audit_row_change();
create trigger audit_custom_field_definitions after insert or update or delete on public.custom_field_definitions
  for each row execute function public.audit_row_change();
create trigger audit_brands after insert or update or delete on public.brands
  for each row execute function public.audit_row_change();
create trigger audit_models after insert or update or delete on public.models
  for each row execute function public.audit_row_change();
-- People and assets
create trigger audit_employees after insert or update or delete on public.employees
  for each row execute function public.audit_row_change();
create trigger audit_assets after insert or update or delete on public.assets
  for each row execute function public.audit_row_change();
-- Workflows
create trigger audit_maintenance_records after insert or update or delete on public.maintenance_records
  for each row execute function public.audit_row_change();
create trigger audit_maintenance_photos after insert or update or delete on public.maintenance_photos
  for each row execute function public.audit_row_change();
create trigger audit_disposal_requests after insert or update or delete on public.disposal_requests
  for each row execute function public.audit_row_change();
create trigger audit_asset_requests after insert or update or delete on public.asset_requests
  for each row execute function public.audit_row_change();
create trigger audit_asset_returns after insert or update or delete on public.asset_returns
  for each row execute function public.audit_row_change();
create trigger audit_item_requests after insert or update or delete on public.item_requests
  for each row execute function public.audit_row_change();
