-- =============================================================================
-- Department holders (2026-12-24)
--
-- Until now only a PERSON could hold an asset, so a shared printer, a Wi-Fi point
-- or a meeting-room TV had no holder and showed as "Available", the same as a
-- spare laptop in the IT Store. Now an asset can be held by:
--   * a person          (assigned_employee_id)   -> In use
--   * a whole department (assigned_department_id) -> In use, shown as "(shared)"
--   * nobody                                      -> Available = a real spare
-- Never by both. Only relocate_asset() changes the holder (no column grant).
-- =============================================================================

-- 1. The new column, linked to a department of the SAME company (composite FK).
alter table public.assets add column assigned_department_id uuid;
alter table public.assets
  add constraint assets_assigned_department_fk
  foreign key (organization_id, assigned_department_id)
  references public.departments (organization_id, id);
create index assets_assigned_department_idx on public.assets (assigned_department_id)
  where assigned_department_id is not null;

-- 2. The holder rules (written so they can never evaluate to NULL).
alter table public.assets drop constraint assets_in_use_needs_holder;
alter table public.assets drop constraint assets_holder_not_available;
alter table public.assets
  add constraint assets_one_holder
    check (num_nonnulls(assigned_employee_id, assigned_department_id) <= 1),
  add constraint assets_in_use_needs_holder
    check (status <> 'in_use' or num_nonnulls(assigned_employee_id, assigned_department_id) = 1),
  add constraint assets_holder_not_available
    check (status <> 'available' or num_nonnulls(assigned_employee_id, assigned_department_id) = 0);

-- 3. The movement history remembers department hand-overs too.
alter table public.asset_movements
  add column from_department_id uuid,
  add column to_department_id uuid,
  add constraint asset_movements_from_department_fk
    foreign key (organization_id, from_department_id) references public.departments (organization_id, id),
  add constraint asset_movements_to_department_fk
    foreign key (organization_id, to_department_id) references public.departments (organization_id, id);
-- A move must still change something: the person, the department or the place.
alter table public.asset_movements drop constraint asset_movements_changes_something;
alter table public.asset_movements add constraint asset_movements_changes_something check (
  from_employee_id is distinct from to_employee_id
  or from_department_id is distinct from to_department_id
  or from_location_id is distinct from to_location_id
);

-- 4. relocate_asset() gets one more (optional) argument: the department.
--    Old calls with 5 arguments keep working (the new one defaults to NULL).
drop function public.relocate_asset(uuid, uuid, uuid, date, text);
create function public.relocate_asset(
  p_asset_id uuid,
  p_to_employee_id uuid,
  p_to_location_id uuid,
  p_moved_at date default current_date,
  p_reason text default null,
  p_to_department_id uuid default null   -- NEW: give it to a whole department instead of a person
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset       public.assets;
  v_new_status  public.asset_status;
  v_had_holder  boolean;
  v_has_holder  boolean;
  v_id          uuid;
begin
  -- Lock the asset row: two people relocating the same asset at once wait for each other.
  select * into v_asset from public.assets where id = p_asset_id for update;

  if not found or not public.has_org_role(v_asset.organization_id,
                        array['owner', 'admin', 'asset_manager']::public.org_role[]) then
    raise exception 'Asset not found, or you are not allowed to relocate it' using errcode = '42501';
  end if;
  if v_asset.status = 'disposed' then
    raise exception 'A disposed asset cannot be relocated';
  end if;
  if p_to_employee_id is not null and p_to_department_id is not null then
    raise exception 'Choose a person OR a department, not both';
  end if;
  if p_to_employee_id is not null and not exists (
    select 1 from public.employees e
    where e.id = p_to_employee_id and e.organization_id = v_asset.organization_id and e.is_active
  ) then
    raise exception 'Choose an active employee of this organization';
  end if;
  if p_to_department_id is not null and not exists (
    select 1 from public.departments d
    where d.id = p_to_department_id and d.organization_id = v_asset.organization_id and d.is_active
  ) then
    raise exception 'Choose an active department of this organization';
  end if;
  if p_to_location_id is not null and not exists (
    select 1 from public.locations l
    where l.id = p_to_location_id and l.organization_id = v_asset.organization_id and l.is_active
  ) then
    raise exception 'Choose an active location of this organization';
  end if;
  if p_to_employee_id is not distinct from v_asset.assigned_employee_id
     and p_to_department_id is not distinct from v_asset.assigned_department_id
     and p_to_location_id is not distinct from v_asset.location_id then
    raise exception 'Nothing changes: choose a different holder or location';
  end if;
  if coalesce(p_moved_at, current_date) > current_date then
    raise exception 'The date of the move cannot be in the future';
  end if;

  -- The holder is a person OR a department. Someone holds it -> In use; nobody -> Available.
  v_had_holder := v_asset.assigned_employee_id is not null or v_asset.assigned_department_id is not null;
  v_has_holder := p_to_employee_id is not null or p_to_department_id is not null;
  v_new_status := case
    when v_has_holder and v_asset.status = 'available' then 'in_use'
    when not v_has_holder and v_asset.status = 'in_use' then 'available'
    else v_asset.status
  end;

  insert into public.asset_movements (
    organization_id, asset_id, moved_at, from_employee_id, to_employee_id,
    from_department_id, to_department_id,
    from_location_id, to_location_id, reason, moved_by
  ) values (
    v_asset.organization_id, v_asset.id, coalesce(p_moved_at, current_date),
    v_asset.assigned_employee_id, p_to_employee_id,
    v_asset.assigned_department_id, p_to_department_id,
    v_asset.location_id, p_to_location_id, nullif(btrim(p_reason), ''), (select auth.uid())
  )
  returning id into v_id;

  update public.assets
     set assigned_employee_id = p_to_employee_id,
         assigned_department_id = p_to_department_id,
         -- A department that holds the asset is also the one it is charged to (reports).
         department_id = coalesce(p_to_department_id, department_id),
         location_id = p_to_location_id,
         status = v_new_status
   where id = v_asset.id;

  return v_id;
end;
$$;
revoke all on function public.relocate_asset(uuid, uuid, uuid, date, text, uuid) from public, anon;
grant execute on function public.relocate_asset(uuid, uuid, uuid, date, text, uuid) to authenticated;

-- 5. After a repair the asset goes back to In use when a department holds it.
create or replace function public.sync_asset_maintenance_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
     where id = v_asset_id and status in ('available', 'in_use', 'damaged');
  else
    -- No job running any more: back to normal. A person or a department holds it -> In use.
    update public.assets
       set status = case when assigned_employee_id is null and assigned_department_id is null
                         then 'available'::public.asset_status
                         else 'in_use'::public.asset_status end
     where id = v_asset_id and status = 'under_maintenance';
  end if;
  return null;  -- AFTER trigger: the return value is ignored
end;
$function$;

-- 6. A disposed asset leaves its department too (and the history says so).
create or replace function public.complete_disposal(p_request_id uuid, p_disposed_on date DEFAULT CURRENT_DATE, p_disposal_value numeric DEFAULT NULL::numeric, p_notes text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_request public.disposal_requests;
  v_asset   public.assets;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_request from public.disposal_requests where id = p_request_id for update;
  if not found or not public.has_org_role(v_request.organization_id,
                        array['owner', 'admin', 'asset_manager']::public.org_role[]) then
    raise exception 'Disposal request not found, or you are not allowed to complete it' using errcode = '42501';
  end if;
  if v_request.status <> 'approved' then
    raise exception 'Only an approved request can be completed (this one is %)', v_request.status;
  end if;
  if coalesce(p_disposed_on, current_date) > current_date then
    raise exception 'The disposal date cannot be in the future';
  end if;
  if p_disposal_value is not null and p_disposal_value < 0 then
    raise exception 'The amount received cannot be negative';
  end if;

  -- 1. The request is done (the guard trigger on assets looks for this row).
  update public.disposal_requests
     set status = 'completed',
         disposed_on = coalesce(p_disposed_on, current_date),
         disposal_value = p_disposal_value,
         disposal_notes = nullif(btrim(p_notes), ''),
         completed_by = auth.uid()
   where id = v_request.id;

  -- 2. Open maintenance jobs stop. (The Phase 5 trigger then puts an asset that
  --    was "Under maintenance" back to In use / Available, just before step 4.)
  update public.maintenance_records
     set status = 'cancelled',
         description = left(concat_ws(E'\n', description, 'Cancelled: the asset was disposed of.'), 2000)
   where asset_id = v_request.asset_id and status in ('scheduled', 'in_progress');

  -- 3. Still held by someone (a person or a department)? Record that it came back, so the history is complete.
  select * into v_asset from public.assets where id = v_request.asset_id for update;
  if v_asset.assigned_employee_id is not null or v_asset.assigned_department_id is not null then
    insert into public.asset_movements (
      organization_id, asset_id, moved_at, from_employee_id, to_employee_id,
      from_department_id, to_department_id,
      from_location_id, to_location_id, reason, moved_by
    ) values (
      v_asset.organization_id, v_asset.id, coalesce(p_disposed_on, current_date),
      v_asset.assigned_employee_id, null, v_asset.assigned_department_id, null,
      v_asset.location_id, v_asset.location_id,
      'Returned for disposal', auth.uid()
    );
  end if;

  -- 4. The asset is gone.
  update public.assets
     set status = 'disposed',
         assigned_employee_id = null,
         assigned_department_id = null
   where id = v_asset.id;
end;
$function$;

-- 7. Demo / existing data, one time: shared things that are working in a room
--    become "held by the department they are charged to". Real spares stay
--    Available: everything in the IT Store, the vehicles, and the office chairs
--    (the student's choice). Done through the same rules as relocate_asset.
do $$
declare
  r record;
begin
  for r in
    select a.id, a.organization_id, a.department_id, a.location_id, a.status
      from public.assets a
      join public.asset_categories c on c.id = a.category_id
      left join public.locations l on l.id = a.location_id
     where a.status in ('available', 'under_maintenance', 'damaged')  -- in repair = still theirs
       and a.assigned_employee_id is null
       and a.department_id is not null
       and c.section <> 'vehicle'
       and c.name not in ('Office chair')
       and coalesce(l.name, '') <> 'IT Store'
  loop
    insert into public.asset_movements (organization_id, asset_id, moved_at, to_department_id,
                                        from_location_id, to_location_id, reason)
    values (r.organization_id, r.id, current_date, r.department_id, r.location_id, r.location_id,
            'Shared asset: held by its department');
    update public.assets
       set assigned_department_id = r.department_id,
           status = case when status = 'available' then 'in_use'::public.asset_status else status end
     where id = r.id;
  end loop;
end;
$$;
