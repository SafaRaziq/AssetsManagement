-- =============================================================================
-- Relocate: give an asset to an employee, move it to someone else or another
-- place, or return it to the store, with a permanent history.
--
--   asset_movements  one row per move (append-only: nobody can edit or delete it)
--   relocate_asset() the ONLY way to change an asset's holder. It checks the
--                    permission, records the move and updates the asset in ONE
--                    transaction, so history and asset can never disagree.
-- =============================================================================

create table public.asset_movements (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete cascade,
  asset_id          uuid not null,
  -- The day the move happened (can be in the past when entering old records).
  moved_at          date not null default current_date,
  from_employee_id  uuid,
  to_employee_id    uuid,
  from_location_id  uuid,
  to_location_id    uuid,
  reason            text check (reason is null or char_length(reason) <= 500),
  moved_by          uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  unique (organization_id, id),
  -- History disappears only when the asset record itself is deleted (mistakes).
  foreign key (organization_id, asset_id) references public.assets (organization_id, id) on delete cascade,
  -- Employees and locations that appear in history cannot be deleted
  -- (mark them inactive instead), so the history always stays readable.
  foreign key (organization_id, from_employee_id) references public.employees (organization_id, id),
  foreign key (organization_id, to_employee_id)   references public.employees (organization_id, id),
  foreign key (organization_id, from_location_id) references public.locations (organization_id, id),
  foreign key (organization_id, to_location_id)   references public.locations (organization_id, id),
  -- A move must change something. (IS DISTINCT FROM treats NULL as a value, never NULL.)
  constraint asset_movements_changes_something check (
    from_employee_id is distinct from to_employee_id
    or from_location_id is distinct from to_location_id
  )
);
create index asset_movements_asset_idx on public.asset_movements (organization_id, asset_id, moved_at desc, created_at desc);
create index asset_movements_org_date_idx on public.asset_movements (organization_id, moved_at desc, created_at desc);
comment on table public.asset_movements is 'History of who held an asset and where it was (written by relocate_asset only).';

-- -----------------------------------------------------------------------------
-- The relocate function
--   p_to_employee_id: new holder, or NULL = back to the store (nobody)
--   p_to_location_id: new location, or NULL = no location
-- Status follows automatically: Available -> In use when someone gets it,
-- In use -> Available when it is returned. Other statuses stay as they are.
-- -----------------------------------------------------------------------------
create or replace function public.relocate_asset(
  p_asset_id        uuid,
  p_to_employee_id  uuid,
  p_to_location_id  uuid,
  p_moved_at        date default current_date,
  p_reason          text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset       public.assets;
  v_new_status  public.asset_status;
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
  if p_to_employee_id is not null and not exists (
    select 1 from public.employees e
    where e.id = p_to_employee_id and e.organization_id = v_asset.organization_id and e.is_active
  ) then
    raise exception 'Choose an active employee of this organization';
  end if;
  if p_to_location_id is not null and not exists (
    select 1 from public.locations l
    where l.id = p_to_location_id and l.organization_id = v_asset.organization_id and l.is_active
  ) then
    raise exception 'Choose an active location of this organization';
  end if;
  if p_to_employee_id is not distinct from v_asset.assigned_employee_id
     and p_to_location_id is not distinct from v_asset.location_id then
    raise exception 'Nothing changes: choose a different person or location';
  end if;
  if coalesce(p_moved_at, current_date) > current_date then
    raise exception 'The date of the move cannot be in the future';
  end if;

  v_new_status := case
    when p_to_employee_id is not null and v_asset.status = 'available' then 'in_use'
    when p_to_employee_id is null and v_asset.status = 'in_use' then 'available'
    else v_asset.status
  end;

  insert into public.asset_movements (
    organization_id, asset_id, moved_at, from_employee_id, to_employee_id,
    from_location_id, to_location_id, reason, moved_by
  ) values (
    v_asset.organization_id, v_asset.id, coalesce(p_moved_at, current_date),
    v_asset.assigned_employee_id, p_to_employee_id,
    v_asset.location_id, p_to_location_id, nullif(btrim(p_reason), ''), (select auth.uid())
  )
  returning id into v_id;

  update public.assets
     set assigned_employee_id = p_to_employee_id,
         location_id = p_to_location_id,
         status = v_new_status
   where id = v_asset.id;

  return v_id;
end;
$$;

revoke execute on function public.relocate_asset(uuid, uuid, uuid, date, text) from public, anon;
grant execute on function public.relocate_asset(uuid, uuid, uuid, date, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Privileges + RLS: read only. Rows are written by relocate_asset() only.
-- -----------------------------------------------------------------------------
revoke all on public.asset_movements from anon, authenticated;
grant select on public.asset_movements to authenticated;

alter table public.asset_movements enable row level security;

create policy "asset_movements: managers see all, staff see moves to them"
  on public.asset_movements for select to authenticated
  using (
    public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[])
    or public.is_my_employee(to_employee_id)
  );
