-- =============================================================================
-- Phase 6: disposal workflow  (request -> approve -> disposed)
--
--   An asset leaves the company (sold, donated, recycled, scrapped or written
--   off) in three steps, each done by a different kind of person:
--
--     1. REQUEST   Owner / Admin / ICT Officer asks to dispose of an asset:
--                  why, how, and roughly what it is worth.            -> pending
--     2. REVIEW    an Owner / Admin approves or rejects it. Never the person
--                  who asked (separation of duties: nobody can get rid of
--                  company property on their own).              -> approved / rejected
--     3. COMPLETE  when the asset has really gone, Owner / Admin / ICT Officer
--                  records the date and the money received.           -> completed
--                  The asset becomes "Disposed" in the same transaction.
--
--   A pending or approved request can be cancelled by the requester or an
--   Owner / Admin.                                                    -> cancelled
--
-- Clients can only READ disposal_requests. Every change goes through the four
-- functions below, which check the permission and the current status in one
-- place, so a step can never be skipped.
--
-- A guard trigger on assets makes "Disposed" final and reachable ONLY through
-- this workflow (the asset form never offered it, now the database forbids it).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Enumerated types
-- -----------------------------------------------------------------------------
create type public.disposal_method as enum ('sold', 'donated', 'recycled', 'scrapped', 'written_off');
create type public.disposal_status as enum ('pending', 'approved', 'rejected', 'completed', 'cancelled');

-- -----------------------------------------------------------------------------
-- 2. The table
-- -----------------------------------------------------------------------------
create table public.disposal_requests (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  asset_id         uuid not null,
  -- Step 1: the request
  method           public.disposal_method not null,
  reason           text not null check (char_length(btrim(reason)) between 1 and 1000),
  estimated_value  numeric(14, 2) check (estimated_value is null or estimated_value >= 0),
  requested_by     uuid references public.profiles (id) on delete set null,
  status           public.disposal_status not null default 'pending',
  -- Step 2: the review
  reviewed_by      uuid references public.profiles (id) on delete set null,
  reviewed_at      timestamptz,
  review_notes     text check (review_notes is null or char_length(review_notes) <= 1000),
  -- Step 3: the asset has really gone
  disposed_on      date,
  disposal_value   numeric(14, 2) check (disposal_value is null or disposal_value >= 0),  -- money received
  disposal_notes   text check (disposal_notes is null or char_length(disposal_notes) <= 1000), -- buyer, receipt no., ...
  completed_by     uuid references public.profiles (id) on delete set null,
  -- Cancelled by whom
  cancelled_by     uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  unique (organization_id, id),
  -- The asset must be in the same organization. Requests disappear only when the
  -- asset record itself is deleted (a mistake).
  foreign key (organization_id, asset_id) references public.assets (organization_id, id) on delete cascade,

  -- Separation of duties, also in the table itself. (Always true/false, never NULL.)
  constraint disposal_reviewer_not_requester check (
    reviewed_by is null or requested_by is null or reviewed_by <> requested_by
  ),
  constraint disposal_completed_needs_date check (status <> 'completed' or disposed_on is not null)
);

-- Only ONE open (pending or approved) request per asset at a time.
create unique index disposal_one_open_per_asset on public.disposal_requests (asset_id)
  where status in ('pending', 'approved');
create index disposal_org_status_idx on public.disposal_requests (organization_id, status, created_at desc);

comment on table public.disposal_requests is
  'Disposal workflow (Phase 6): request -> approve/reject -> completed (asset disposed) or cancelled.';

create trigger set_updated_at before update on public.disposal_requests
  for each row execute function public.set_updated_at();
create trigger prevent_org_change before update on public.disposal_requests
  for each row execute function public.prevent_org_change();

-- -----------------------------------------------------------------------------
-- 3. Privileges + RLS: read only. Writes go through the functions in section 5.
--    Managers, Management (viewer) and Auditors see disposals; Staff do not.
-- -----------------------------------------------------------------------------
revoke all on public.disposal_requests from anon, authenticated;
grant select on public.disposal_requests to authenticated;

alter table public.disposal_requests enable row level security;

create policy "disposal_requests: managers, viewers and auditors can read"
  on public.disposal_requests for select to authenticated
  using (public.has_org_role(organization_id,
    array['owner', 'admin', 'asset_manager', 'viewer', 'auditor']::public.org_role[]));

-- -----------------------------------------------------------------------------
-- 4. Guard on assets: "Disposed" is final and only reachable through step 3.
--    The asset form never offers "Disposed"; this makes the database refuse it
--    too, whatever a client sends.
-- -----------------------------------------------------------------------------
create or replace function public.guard_disposed_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'disposed' then
      raise exception 'A new asset cannot start as Disposed: use the disposal workflow';
    end if;
    return new;
  end if;

  -- UPDATE
  if old.status = 'disposed' and new.status <> 'disposed' then
    raise exception 'A disposed asset cannot change its status any more';
  end if;
  if new.status = 'disposed' and old.status <> 'disposed'
     and not exists (select 1 from public.disposal_requests d
                     where d.asset_id = new.id and d.status = 'completed') then
    raise exception 'An asset becomes Disposed only by completing an approved disposal request';
  end if;
  return new;
end;
$$;

create trigger guard_disposed_status before insert or update of status on public.assets
  for each row execute function public.guard_disposed_status();
revoke execute on function public.guard_disposed_status() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. The workflow functions. All SECURITY DEFINER with an empty search_path;
--    each one checks WHO is calling and the request's CURRENT status, and locks
--    the row (FOR UPDATE) so two people can't act on the same request at once.
--    "Not found" is also the answer when you may not see it, so nothing leaks.
-- -----------------------------------------------------------------------------

-- 5.1 Step 1: ask to dispose of an asset. Returns the new request's id.
create or replace function public.request_disposal(
  p_asset_id        uuid,
  p_method          public.disposal_method,
  p_reason          text,
  p_estimated_value numeric default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset public.assets;
  v_id    uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_asset from public.assets where id = p_asset_id for update;
  if not found or not public.has_org_role(v_asset.organization_id,
                        array['owner', 'admin', 'asset_manager']::public.org_role[]) then
    raise exception 'Asset not found, or you are not allowed to request its disposal' using errcode = '42501';
  end if;
  if v_asset.status = 'disposed' then
    raise exception 'This asset is already disposed';
  end if;
  if exists (select 1 from public.disposal_requests d
             where d.asset_id = v_asset.id and d.status in ('pending', 'approved')) then
    raise exception 'This asset already has an open disposal request';
  end if;
  if p_method is null then
    raise exception 'Choose how the asset will be disposed of';
  end if;
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'Give a reason';
  end if;

  insert into public.disposal_requests (organization_id, asset_id, method, reason, estimated_value, requested_by)
  values (v_asset.organization_id, v_asset.id, p_method, btrim(p_reason), p_estimated_value, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

-- 5.2 Step 2: Owner / Admin approves or rejects (never their own request).
create or replace function public.review_disposal(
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
  v_request public.disposal_requests;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_request from public.disposal_requests where id = p_request_id for update;
  if not found or not public.has_org_role(v_request.organization_id, array['owner', 'admin']::public.org_role[]) then
    raise exception 'Disposal request not found, or you are not allowed to approve it' using errcode = '42501';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'This request is already %', v_request.status;
  end if;
  if v_request.requested_by = auth.uid() then
    raise exception 'You cannot approve or reject your own request: another Administrator must do it';
  end if;
  if not p_approve and coalesce(btrim(p_notes), '') = '' then
    raise exception 'Say why the request is rejected';
  end if;

  update public.disposal_requests
     set status = case when p_approve then 'approved' else 'rejected' end::public.disposal_status,
         reviewed_by = auth.uid(),
         reviewed_at = now(),
         review_notes = nullif(btrim(p_notes), '')
   where id = v_request.id;
end;
$$;

-- 5.3 Step 3: the asset has really gone. The request becomes "completed" and the
--     asset "Disposed", in one transaction:
--       - open maintenance jobs of the asset are cancelled
--       - if an employee still holds it, a last move "back from <holder>" is
--         recorded in the relocation history and the holder is cleared
create or replace function public.complete_disposal(
  p_request_id     uuid,
  p_disposed_on    date default current_date,
  p_disposal_value numeric default null,
  p_notes          text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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

  -- 3. Still held by someone? Record that it came back, so the history is complete.
  select * into v_asset from public.assets where id = v_request.asset_id for update;
  if v_asset.assigned_employee_id is not null then
    insert into public.asset_movements (
      organization_id, asset_id, moved_at, from_employee_id, to_employee_id,
      from_location_id, to_location_id, reason, moved_by
    ) values (
      v_asset.organization_id, v_asset.id, coalesce(p_disposed_on, current_date),
      v_asset.assigned_employee_id, null, v_asset.location_id, v_asset.location_id,
      'Returned for disposal', auth.uid()
    );
  end if;

  -- 4. The asset is gone.
  update public.assets
     set status = 'disposed',
         assigned_employee_id = null
   where id = v_asset.id;
end;
$$;

-- 5.4 Cancel a pending or approved request: the requester, or an Owner / Admin.
create or replace function public.cancel_disposal(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.disposal_requests;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_request from public.disposal_requests where id = p_request_id for update;
  if not found or not (
    (v_request.requested_by = auth.uid()
       and public.has_org_role(v_request.organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]))
    or public.has_org_role(v_request.organization_id, array['owner', 'admin']::public.org_role[])
  ) then
    raise exception 'Disposal request not found, or you are not allowed to cancel it' using errcode = '42501';
  end if;
  if v_request.status not in ('pending', 'approved') then
    raise exception 'This request is already %', v_request.status;
  end if;

  update public.disposal_requests
     set status = 'cancelled', cancelled_by = auth.uid()
   where id = v_request.id;
end;
$$;

revoke execute on function public.request_disposal(uuid, public.disposal_method, text, numeric) from public, anon;
revoke execute on function public.review_disposal(uuid, boolean, text) from public, anon;
revoke execute on function public.complete_disposal(uuid, date, numeric, text) from public, anon;
revoke execute on function public.cancel_disposal(uuid) from public, anon;
grant execute on function public.request_disposal(uuid, public.disposal_method, text, numeric) to authenticated;
grant execute on function public.review_disposal(uuid, boolean, text) to authenticated;
grant execute on function public.complete_disposal(uuid, date, numeric, text) to authenticated;
grant execute on function public.cancel_disposal(uuid) to authenticated;
