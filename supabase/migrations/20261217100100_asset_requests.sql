-- =============================================================================
-- Asset requests (2026-12-17)
--
--   Any member (Staff, Management, Auditor, ...) can ask for an asset that the
--   company has put aside for that purpose. An Administrator or ICT Officer
--   approves it (the asset is then handed to the requester's staff record,
--   exactly like Relocate) or rejects it with a reason.
--
--   "Available" and "can be requested" are two DIFFERENT things:
--     - status = available   : the asset is in the store, nobody holds it
--                              (spare parts, a server waiting to be installed,
--                              a pool car, a laptop for a new joiner...)
--     - requestable = true   : an Administrator / ICT Officer ticked "Open for
--                              asset requests" on the asset's Edit page.
--   Only assets that are BOTH can be requested. The tick stays on when the asset
--   is handed out, so it is offered again as soon as it comes back to the store.
--   New assets start NOT requestable: nothing is offered by accident.
--
--   pending ──approve──▶ approved   (asset handed to the requester)
--      │    ──reject───▶ rejected   (reason required)
--      └────cancel─────▶ cancelled  (the requester, or an Admin / ICT Officer)
--
-- Clients only READ asset_requests; every change goes through the functions.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. The "Open for asset requests" tick on assets
-- -----------------------------------------------------------------------------
alter table public.assets add column requestable boolean not null default false;
comment on column public.assets.requestable is
  'Ticked by an Administrator / ICT Officer: members may request this asset while it is Available.';
-- Same column privileges as the other asset fields (RLS: managers only).
grant insert (requestable), update (requestable) on public.assets to authenticated;

-- -----------------------------------------------------------------------------
-- 2. The table
-- -----------------------------------------------------------------------------
create type public.asset_request_status as enum ('pending', 'approved', 'rejected', 'cancelled');

create table public.asset_requests (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  asset_id         uuid not null,
  -- Who asked (login) and their staff record (the asset goes to that record).
  requested_by     uuid references public.profiles (id) on delete set null,
  employee_id      uuid not null,
  reason           text not null check (char_length(btrim(reason)) between 1 and 500),
  status           public.asset_request_status not null default 'pending',
  reviewed_by      uuid references public.profiles (id) on delete set null,
  reviewed_at      timestamptz,
  review_notes     text check (review_notes is null or char_length(review_notes) <= 500),
  cancelled_by     uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  unique (organization_id, id),
  foreign key (organization_id, asset_id) references public.assets (organization_id, id) on delete cascade,
  foreign key (organization_id, employee_id) references public.employees (organization_id, id) on delete cascade,
  -- Nobody approves their own request. (Always true/false, never NULL.)
  constraint asset_request_reviewer_not_requester check (
    reviewed_by is null or requested_by is null or reviewed_by <> requested_by
  )
);

-- One waiting request per asset: first come, first served.
create unique index asset_requests_one_pending_per_asset on public.asset_requests (asset_id)
  where status = 'pending';
create index asset_requests_org_status_idx on public.asset_requests (organization_id, status, created_at desc);
create index asset_requests_requester_idx on public.asset_requests (requested_by, created_at desc);

comment on table public.asset_requests is
  'Members ask for a requestable, available asset; an Administrator / ICT Officer approves (asset handed over) or rejects.';

create trigger set_updated_at before update on public.asset_requests
  for each row execute function public.set_updated_at();
create trigger prevent_org_change before update on public.asset_requests
  for each row execute function public.prevent_org_change();

-- -----------------------------------------------------------------------------
-- 3. Privileges + RLS: read only.
--    Everyone sees their OWN requests; Administrators, ICT Officers,
--    Management and Auditors see all of them.
-- -----------------------------------------------------------------------------
revoke all on public.asset_requests from anon, authenticated;
grant select on public.asset_requests to authenticated;
alter table public.asset_requests enable row level security;

create policy "asset_requests: own requests, or managers, viewers and auditors"
  on public.asset_requests for select to authenticated
  using (
    (requested_by = (select auth.uid()) and public.is_org_member(organization_id))
    or public.has_org_role(organization_id, array['admin', 'asset_manager', 'viewer', 'auditor']::public.org_role[])
  );

-- -----------------------------------------------------------------------------
-- 4. What can be requested right now (the "Asset requests" page).
--    Staff may not read the asset register (RLS), so this function returns
--    ONLY harmless fields of requestable + available assets of the caller's
--    company: no prices, suppliers or notes.
-- -----------------------------------------------------------------------------
create or replace function public.requestable_assets()
returns table (
  id            uuid,
  asset_tag     text,
  name          text,
  category      text,
  section       public.asset_section,
  brand         text,
  model         text,
  location      text,
  specs         jsonb,      -- the category's extra fields, e.g. CPU / RAM of a laptop
  requested     boolean,    -- someone already asked: waiting for approval
  requested_by_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.asset_tag, a.name, c.name, c.section, b.name, m.name, l.name, a.custom_fields,
         r.id is not null, coalesce(r.requested_by = (select auth.uid()), false)
  from public.assets a
  join public.asset_categories c on c.id = a.category_id
  left join public.brands b on b.id = a.brand_id
  left join public.models m on m.id = a.model_id
  left join public.locations l on l.id = a.location_id
  left join public.asset_requests r on r.asset_id = a.id and r.status = 'pending'
  where a.requestable
    and a.status = 'available'
    and a.assigned_employee_id is null
    and public.is_org_member(a.organization_id)
  order by c.name, b.name nulls last, m.name nulls last, a.asset_tag;
$$;

-- -----------------------------------------------------------------------------
-- 5. The workflow functions (SECURITY DEFINER, empty search_path). Each checks
--    WHO is calling and the CURRENT status, and locks the rows it changes.
-- -----------------------------------------------------------------------------

-- 5.1 Ask for an asset. Returns the new request's id.
create or replace function public.request_asset(p_asset_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset    public.assets;
  v_employee uuid;
  v_pending  public.asset_requests;
  v_id       uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_asset from public.assets where id = p_asset_id for update;
  if not found or not public.is_org_member(v_asset.organization_id) then
    raise exception 'Asset not found' using errcode = '42501';
  end if;
  if not v_asset.requestable then
    raise exception 'This asset is not available for request';
  end if;
  if v_asset.status <> 'available' or v_asset.assigned_employee_id is not null then
    raise exception 'This asset is not available for request right now (it is not in the store)';
  end if;

  select * into v_pending from public.asset_requests where asset_id = v_asset.id and status = 'pending';
  if found then
    if v_pending.requested_by = auth.uid() then
      raise exception 'You have already asked for this asset: wait for the answer';
    end if;
    raise exception 'Someone else has already asked for this asset: it is waiting for approval';
  end if;

  -- The asset is handed to a STAFF RECORD, so the requester needs one.
  select e.id into v_employee from public.employees e
  where e.organization_id = v_asset.organization_id and e.user_id = auth.uid() and e.is_active;
  if v_employee is null then
    raise exception 'You need a staff record first: My profile → Register me as staff';
  end if;

  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'Say why you need this asset';
  end if;

  insert into public.asset_requests (organization_id, asset_id, requested_by, employee_id, reason)
  values (v_asset.organization_id, v_asset.id, auth.uid(), v_employee, btrim(p_reason))
  returning id into v_id;
  return v_id;
end;
$$;

-- 5.2 Approve (the asset is handed over, like Relocate) or reject (reason required).
create or replace function public.review_asset_request(
  p_request_id uuid,
  p_approve    boolean,
  p_notes      text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request  public.asset_requests;
  v_asset    public.assets;
  v_location uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_request from public.asset_requests where id = p_request_id for update;
  if not found or not public.has_org_role(v_request.organization_id,
                        array['admin', 'asset_manager']::public.org_role[]) then
    raise exception 'Request not found, or you are not allowed to decide on it' using errcode = '42501';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'This request is already %', v_request.status;
  end if;
  if v_request.requested_by = auth.uid() then
    raise exception 'You cannot decide on your own request: another Administrator or ICT Officer must do it';
  end if;

  if p_approve then
    select * into v_asset from public.assets where id = v_request.asset_id for update;
    if v_asset.status <> 'available' or v_asset.assigned_employee_id is not null then
      raise exception 'The asset is no longer in the store: reject this request instead';
    end if;
    -- Hand it over with the Relocate function, so it appears in the asset's
    -- history. It goes to the person's own room if their staff record has one.
    select coalesce(e.location_id, v_asset.location_id) into v_location
    from public.employees e where e.id = v_request.employee_id;
    perform public.relocate_asset(v_asset.id, v_request.employee_id, v_location, current_date,
                                  'Asset request approved');
  elsif coalesce(btrim(p_notes), '') = '' then
    raise exception 'Say why the request is rejected';
  end if;

  update public.asset_requests
     set status = case when p_approve then 'approved' else 'rejected' end::public.asset_request_status,
         reviewed_by = auth.uid(),
         reviewed_at = now(),
         review_notes = nullif(btrim(p_notes), '')
   where id = v_request.id;
end;
$$;

-- 5.3 Cancel a waiting request: the requester, or an Administrator / ICT Officer.
create or replace function public.cancel_asset_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.asset_requests;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_request from public.asset_requests where id = p_request_id for update;
  if not found or not (
    (v_request.requested_by = auth.uid() and public.is_org_member(v_request.organization_id))
    or public.has_org_role(v_request.organization_id, array['admin', 'asset_manager']::public.org_role[])
  ) then
    raise exception 'Request not found, or you are not allowed to cancel it' using errcode = '42501';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'This request is already %', v_request.status;
  end if;

  update public.asset_requests
     set status = 'cancelled', cancelled_by = auth.uid()
   where id = v_request.id;
end;
$$;

revoke execute on function public.requestable_assets() from public, anon;
revoke execute on function public.request_asset(uuid, text) from public, anon;
revoke execute on function public.review_asset_request(uuid, boolean, text) from public, anon;
revoke execute on function public.cancel_asset_request(uuid) from public, anon;
grant execute on function public.requestable_assets() to authenticated;
grant execute on function public.request_asset(uuid, text) to authenticated;
grant execute on function public.review_asset_request(uuid, boolean, text) to authenticated;
grant execute on function public.cancel_asset_request(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Notifications (written by this trigger only)
--    new request → Administrators + ICT Officers (not the requester)
--    decided     → the requester; the "please decide" messages are archived
-- -----------------------------------------------------------------------------
create or replace function public.notify_asset_request()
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
      'asset_request', 'Asset request waiting',
      v_asset || ' · requested by ' || public.display_name(new.requested_by),
      v_link, new.id);
    return new;
  end if;

  if new.status = old.status then
    return new;
  end if;
  -- No longer waiting: the "please decide" messages are done.
  perform public.archive_notifications(new.id, array['asset_request']::public.notification_kind[]);

  if new.status = 'approved' then
    perform public.notify_user(new.organization_id, new.requested_by, 'asset_request_decided',
      'Asset request approved', v_asset || ' · it is now assigned to you. Collect it from the ICT team.',
      v_link, new.id);
  elsif new.status = 'rejected' then
    perform public.notify_user(new.organization_id, new.requested_by, 'asset_request_decided',
      'Asset request rejected', v_asset || coalesce(' · ' || new.review_notes, ''), v_link, new.id);
  end if;
  return new;
end;
$$;

create trigger notify_asset_request
  after insert or update of status on public.asset_requests
  for each row execute function public.notify_asset_request();
revoke execute on function public.notify_asset_request() from public, anon, authenticated;
