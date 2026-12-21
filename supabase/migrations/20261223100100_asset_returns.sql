-- =============================================================================
-- Asset returns (2026-12-23), step 2 of 2
--
--   The person who HOLDS an asset (their staff record is its holder) can ask to
--   return it to HQ and say why: needs repair, upgrade, no longer needed,
--   leaving / changing job, or something else.
--   An Administrator or ICT Officer confirms when the asset is back
--   ("received"): it leaves the person (like Relocate, so it is in the asset's
--   history) and goes to the room they choose, normally the IT Store.
--   Returned for repair -> the asset becomes "Damaged", so the ICT team sees it
--   needs fixing. Otherwise an asset that was In use becomes Available.
--
--   pending ──receive──▶ received   (asset back at HQ)
--      │    ──reject───▶ rejected   (reason required, e.g. "keep it until May")
--      └────cancel─────▶ cancelled  (the person, or an Admin / ICT Officer)
--
-- Clients only READ asset_returns; every change goes through the functions.
-- =============================================================================

create type public.asset_return_reason as enum ('repair', 'upgrade', 'not_needed', 'leaving', 'other');
create type public.asset_return_status as enum ('pending', 'received', 'rejected', 'cancelled');

create table public.asset_returns (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  asset_id         uuid not null,
  -- Who asked (login) and the staff record that held the asset.
  requested_by     uuid references public.profiles (id) on delete set null,
  employee_id      uuid not null,
  reason           public.asset_return_reason not null,
  details          text check (details is null or char_length(details) <= 500),
  status           public.asset_return_status not null default 'pending',
  reviewed_by      uuid references public.profiles (id) on delete set null,
  reviewed_at      timestamptz,
  review_notes     text check (review_notes is null or char_length(review_notes) <= 500),
  cancelled_by     uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  unique (organization_id, id),
  foreign key (organization_id, asset_id) references public.assets (organization_id, id) on delete cascade,
  foreign key (organization_id, employee_id) references public.employees (organization_id, id) on delete cascade,
  -- "Other" needs a few words. (coalesce: the check is never NULL.)
  constraint asset_return_other_needs_details check (reason <> 'other' or coalesce(btrim(details), '') <> ''),
  -- Nobody confirms their own return.
  constraint asset_return_reviewer_not_requester check (
    reviewed_by is null or requested_by is null or reviewed_by <> requested_by
  )
);

-- One waiting return per asset.
create unique index asset_returns_one_pending_per_asset on public.asset_returns (asset_id) where status = 'pending';
create index asset_returns_org_status_idx on public.asset_returns (organization_id, status, created_at desc);
create index asset_returns_requester_idx on public.asset_returns (requested_by, created_at desc);

comment on table public.asset_returns is
  'The holder of an asset asks to return it to HQ (with a reason); an Administrator / ICT Officer confirms it is back.';

create trigger set_updated_at before update on public.asset_returns
  for each row execute function public.set_updated_at();
create trigger prevent_org_change before update on public.asset_returns
  for each row execute function public.prevent_org_change();

-- Privileges + RLS: read only. Own returns, or the roles that see all requests.
revoke all on public.asset_returns from anon, authenticated;
grant select on public.asset_returns to authenticated;
alter table public.asset_returns enable row level security;

create policy "asset_returns: own returns, or managers, viewers and auditors"
  on public.asset_returns for select to authenticated
  using (
    (requested_by = (select auth.uid()) and public.is_org_member(organization_id))
    or public.has_org_role(organization_id, array['admin', 'asset_manager', 'viewer', 'auditor']::public.org_role[])
  );

-- -----------------------------------------------------------------------------
-- The workflow functions (SECURITY DEFINER, empty search_path). Each checks WHO
-- is calling and the CURRENT status, and locks the rows it changes.
-- -----------------------------------------------------------------------------

-- 1. Ask to return an asset I hold. Returns the new return's id.
create or replace function public.request_asset_return(
  p_asset_id uuid,
  p_reason   public.asset_return_reason,
  p_details  text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset    public.assets;
  v_employee uuid;
  v_id       uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_asset from public.assets where id = p_asset_id for update;
  if not found or not public.is_org_member(v_asset.organization_id) then
    raise exception 'Asset not found' using errcode = '42501';
  end if;

  -- Only the person who holds it (their active staff record is the holder).
  select e.id into v_employee from public.employees e
  where e.organization_id = v_asset.organization_id and e.user_id = auth.uid() and e.is_active;
  if v_employee is null or v_asset.assigned_employee_id is distinct from v_employee then
    raise exception 'You can only return an asset that is assigned to you';
  end if;
  if v_asset.status not in ('in_use', 'damaged') then
    raise exception 'This asset cannot be returned now (it is %)', replace(v_asset.status::text, '_', ' ');
  end if;
  if exists (select 1 from public.asset_returns r where r.asset_id = v_asset.id and r.status = 'pending') then
    raise exception 'You have already asked to return this asset: wait for the ICT team';
  end if;
  if p_reason is null then
    raise exception 'Choose why you are returning the asset';
  end if;
  if p_reason = 'other' and coalesce(btrim(p_details), '') = '' then
    raise exception 'Say in a few words why you are returning the asset';
  end if;

  insert into public.asset_returns (organization_id, asset_id, requested_by, employee_id, reason, details)
  values (v_asset.organization_id, v_asset.id, auth.uid(), v_employee, p_reason, nullif(btrim(p_details), ''))
  returning id into v_id;
  return v_id;
end;
$$;

-- 2. The asset is back (received) or the return is refused (rejected, reason required).
create or replace function public.review_asset_return(
  p_return_id   uuid,
  p_receive     boolean,
  p_location_id uuid default null,   -- where the asset is kept now (received only)
  p_notes       text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_return public.asset_returns;
  v_asset  public.assets;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_return from public.asset_returns where id = p_return_id for update;
  if not found or not public.has_org_role(v_return.organization_id,
                        array['admin', 'asset_manager']::public.org_role[]) then
    raise exception 'Return not found, or you are not allowed to decide on it' using errcode = '42501';
  end if;
  if v_return.status <> 'pending' then
    raise exception 'This return is already %', v_return.status;
  end if;
  if v_return.requested_by = auth.uid() then
    raise exception 'You cannot confirm your own return: another Administrator or ICT Officer must do it';
  end if;

  if p_receive then
    select * into v_asset from public.assets where id = v_return.asset_id for update;
    if v_asset.assigned_employee_id is distinct from v_return.employee_id then
      raise exception 'The asset is no longer with this person: reject or cancel this return instead';
    end if;
    if p_location_id is null then
      raise exception 'Choose where the asset is kept now (for example the IT Store)';
    end if;
    -- Take it back with the Relocate function (history + In use -> Available).
    perform public.relocate_asset(v_asset.id, null, p_location_id, current_date,
      'Returned: ' || case v_return.reason
        when 'repair' then 'needs repair' when 'upgrade' then 'upgrade / replacement'
        when 'not_needed' then 'no longer needed' when 'leaving' then 'leaving / changing job'
        else 'other' end
      || coalesce(' (' || v_return.details || ')', ''));
    -- Back for repair: mark it Damaged so it is not handed out again by mistake.
    if v_return.reason = 'repair' then
      update public.assets set status = 'damaged'
       where id = v_asset.id and status in ('available', 'in_use');
    end if;
  elsif coalesce(btrim(p_notes), '') = '' then
    raise exception 'Say why the return is rejected';
  end if;

  update public.asset_returns
     set status = case when p_receive then 'received' else 'rejected' end::public.asset_return_status,
         reviewed_by = auth.uid(),
         reviewed_at = now(),
         review_notes = nullif(btrim(p_notes), '')
   where id = v_return.id;
end;
$$;

-- 3. Cancel a waiting return: the person, or an Administrator / ICT Officer.
create or replace function public.cancel_asset_return(p_return_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_return public.asset_returns;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_return from public.asset_returns where id = p_return_id for update;
  if not found or not (
    (v_return.requested_by = auth.uid() and public.is_org_member(v_return.organization_id))
    or public.has_org_role(v_return.organization_id, array['admin', 'asset_manager']::public.org_role[])
  ) then
    raise exception 'Return not found, or you are not allowed to cancel it' using errcode = '42501';
  end if;
  if v_return.status <> 'pending' then
    raise exception 'This return is already %', v_return.status;
  end if;

  update public.asset_returns set status = 'cancelled', cancelled_by = auth.uid() where id = v_return.id;
end;
$$;

-- 4. My returns, with the asset's tag and name (after the return I can no longer
--    read the asset itself, so this function adds those two harmless fields).
create or replace function public.my_asset_returns()
returns table (
  id           uuid,
  status       public.asset_return_status,
  reason       public.asset_return_reason,
  details      text,
  review_notes text,
  created_at   timestamptz,
  reviewed_at  timestamptz,
  asset_id     uuid,
  asset_tag    text,
  asset_name   text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.status, r.reason, r.details, r.review_notes, r.created_at, r.reviewed_at, a.id, a.asset_tag, a.name
  from public.asset_returns r
  join public.assets a on a.id = r.asset_id
  where r.requested_by = (select auth.uid())
    and public.is_org_member(r.organization_id)
  order by r.created_at desc
  limit 50;
$$;

revoke execute on function public.request_asset_return(uuid, public.asset_return_reason, text) from public, anon;
revoke execute on function public.review_asset_return(uuid, boolean, uuid, text) from public, anon;
revoke execute on function public.cancel_asset_return(uuid) from public, anon;
revoke execute on function public.my_asset_returns() from public, anon;
grant execute on function public.request_asset_return(uuid, public.asset_return_reason, text) to authenticated;
grant execute on function public.review_asset_return(uuid, boolean, uuid, text) to authenticated;
grant execute on function public.cancel_asset_return(uuid) to authenticated;
grant execute on function public.my_asset_returns() to authenticated;

-- -----------------------------------------------------------------------------
-- Notifications (written by this trigger only)
--   new return → Administrators + ICT Officers (not the person returning)
--   decided    → the person; the "please check" messages are archived
-- -----------------------------------------------------------------------------
create or replace function public.notify_asset_return()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset text;
  v_link  text := '/asset-requests';
begin
  select a.asset_tag || ' · ' || a.name into v_asset from public.assets a where a.id = new.asset_id;
  v_asset := coalesce(v_asset, 'An asset');

  if tg_op = 'INSERT' then
    perform public.notify_roles(
      new.organization_id, array['admin', 'asset_manager']::public.org_role[], array[new.requested_by],
      'asset_return', 'Asset return waiting',
      v_asset || ' · returned by ' || public.display_name(new.requested_by), v_link, new.id);
    return new;
  end if;

  if new.status = old.status then
    return new;
  end if;
  perform public.archive_notifications(new.id, array['asset_return']::public.notification_kind[]);

  if new.status = 'received' then
    perform public.notify_user(new.organization_id, new.requested_by, 'asset_return_decided',
      'Asset return received', v_asset || ' · the ICT team has it back. Thank you.', v_link, new.id);
  elsif new.status = 'rejected' then
    perform public.notify_user(new.organization_id, new.requested_by, 'asset_return_decided',
      'Asset return rejected', v_asset || coalesce(' · ' || new.review_notes, ''), v_link, new.id);
  end if;
  return new;
end;
$$;

create trigger notify_asset_return
  after insert or update of status on public.asset_returns
  for each row execute function public.notify_asset_return();
revoke execute on function public.notify_asset_return() from public, anon, authenticated;
