-- =============================================================================
-- Replacement item and upgrade requests (2026-12-23), step 2 of 2
--
-- Two paper forms of the IT department, now in the system:
--   * Asset Replacement Item Form: a part or accessory of an asset needs
--     replacing (e.g. a laptop charger, battery or mouse): damaged, lost,
--     worn out or other.
--   * Asset Upgrade Request Form: an asset needs better parts or software
--     (RAM, storage, software / OS or other).
-- Both live in ONE table, item_requests, with kind = 'replacement' or 'upgrade'.
--
--   The HOLDER of the asset (or an Administrator / ICT Officer on their behalf)
--   fills sections A-E. An Administrator / ICT Officer approves or rejects it,
--   then does the work and fills section F ("completed"). The printed form has
--   three signature boxes (applicant, IT, Head of Department); the HOD signs on
--   paper.
--
--   pending ──approve──▶ approved ──complete──▶ completed
--      │    ──reject───▶ rejected (reason required)
--      └──────cancel───────┴──▶ cancelled
--
-- Clients only READ item_requests; every change goes through the functions.
-- =============================================================================

create type public.item_request_kind as enum ('replacement', 'upgrade');
create type public.item_request_status as enum ('pending', 'approved', 'rejected', 'completed', 'cancelled');

create table public.item_requests (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  kind             public.item_request_kind not null,
  -- The form number, counted per company and kind: replacement 1, 2, 3... (shown as RPL-0001).
  request_no       integer not null check (request_no > 0),
  asset_id         uuid not null,
  -- The applicant (the asset's holder) and who typed the request (the holder or ICT).
  employee_id      uuid not null,
  requested_by     uuid references public.profiles (id) on delete set null,

  -- Section D: the reasons ticked (one or more), "Other" needs a few words.
  --   replacement: damaged, lost, worn_out, other      upgrade: ram, storage, software, other
  reasons          text[] not null,
  reason_other     text check (reason_other is null or char_length(reason_other) <= 200),
  -- Section E: the rows of the table (1-6), as a JSON array, e.g.
  --   replacement: [{"description": "Laptop charger", "qty": 1, "old_returned": true}]
  --   upgrade:     [{"component": "RAM", "current": "8 GB", "requested": "16 GB", "qty": 1}]
  items            jsonb not null,
  -- "Description of problem" (replacement) / "Reason for upgrade" (upgrade).
  problem          text not null check (char_length(btrim(problem)) between 1 and 1000),

  status           public.item_request_status not null default 'pending',
  reviewed_by      uuid references public.profiles (id) on delete set null,
  reviewed_at      timestamptz,
  review_notes     text check (review_notes is null or char_length(review_notes) <= 500),

  -- Section F (for IT): filled when the work is done.
  fulfil_method    text check (fulfil_method is null or fulfil_method in ('stock', 'purchase')),
  new_serial       text check (new_serial is null or char_length(new_serial) <= 100),
  completed_on     date,
  old_item_action  text check (old_item_action is null or old_item_action in ('disposed', 'repair', 'it_store', 'spare')),
  compatibility_checked boolean,          -- upgrade only
  remarks          text check (remarks is null or char_length(remarks) <= 500),
  completed_by     uuid references public.profiles (id) on delete set null,
  cancelled_by     uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  unique (organization_id, id),
  unique (organization_id, kind, request_no),
  foreign key (organization_id, asset_id) references public.assets (organization_id, id) on delete cascade,
  foreign key (organization_id, employee_id) references public.employees (organization_id, id) on delete cascade,
  -- The reasons must fit the kind of form (and at least one is ticked).
  constraint item_request_reasons_fit_kind check (
    cardinality(reasons) >= 1 and
    case kind
      when 'replacement' then reasons <@ array['damaged', 'lost', 'worn_out', 'other']
      else reasons <@ array['ram', 'storage', 'software', 'other']
    end
  ),
  -- (coalesce: the check is never NULL.)
  constraint item_request_other_needs_text check (
    not ('other' = any (reasons)) or coalesce(btrim(reason_other), '') <> ''
  ),
  constraint item_request_items_array check (
    jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 6
  ),
  -- A completed request always has its section F.
  constraint item_request_completed_has_f check (
    status <> 'completed' or (fulfil_method is not null and completed_on is not null and old_item_action is not null)
  )
);

-- One open (waiting or approved) request of each kind per asset.
create unique index item_requests_one_open_per_asset
  on public.item_requests (asset_id, kind) where status in ('pending', 'approved');
create index item_requests_org_status_idx on public.item_requests (organization_id, status, created_at desc);
create index item_requests_requester_idx on public.item_requests (requested_by, created_at desc);
create index item_requests_employee_idx on public.item_requests (employee_id, created_at desc);

comment on table public.item_requests is
  'Asset replacement item / upgrade requests (IT forms ARIF and AURF): holder asks, Admin / ICT Officer approves and completes.';

create trigger set_updated_at before update on public.item_requests
  for each row execute function public.set_updated_at();
create trigger prevent_org_change before update on public.item_requests
  for each row execute function public.prevent_org_change();

-- Privileges + RLS: read only. My requests (I typed it or I am the applicant),
-- or the roles that see all requests.
revoke all on public.item_requests from anon, authenticated;
grant select on public.item_requests to authenticated;
alter table public.item_requests enable row level security;

create policy "item_requests: own requests, or managers, viewers and auditors"
  on public.item_requests for select to authenticated
  using (
    public.is_org_member(organization_id) and (
      requested_by = (select auth.uid())
      or exists (select 1 from public.employees e
                 where e.id = item_requests.employee_id and e.user_id = (select auth.uid()))
    )
    or public.has_org_role(organization_id, array['admin', 'asset_manager', 'viewer', 'auditor']::public.org_role[])
  );

-- -----------------------------------------------------------------------------
-- The workflow functions (SECURITY DEFINER, empty search_path). Each checks WHO
-- is calling and the CURRENT status, and locks the rows it changes.
-- -----------------------------------------------------------------------------

-- 1. Send a request for an asset. Returns the new request's id.
create or replace function public.submit_item_request(
  p_kind         public.item_request_kind,
  p_asset_id     uuid,
  p_reasons      text[],
  p_reason_other text,
  p_items        jsonb,
  p_problem      text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset    public.assets;
  v_mine     uuid;      -- my own active staff record
  v_manager  boolean;   -- Administrator / ICT Officer
  v_items    jsonb := '[]'::jsonb;
  v_item     jsonb;
  v_qty      integer;
  v_no       integer;
  v_id       uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_kind is null then
    raise exception 'Choose replacement or upgrade';
  end if;

  select * into v_asset from public.assets where id = p_asset_id for update;
  if not found or not public.is_org_member(v_asset.organization_id) then
    raise exception 'Asset not found' using errcode = '42501';
  end if;
  v_manager := public.has_org_role(v_asset.organization_id, array['admin', 'asset_manager']::public.org_role[]);

  -- The applicant is always the asset's holder. Only the holder, or an
  -- Administrator / ICT Officer on their behalf, may send the request.
  if v_asset.assigned_employee_id is null then
    raise exception 'This asset has no holder: a request needs the person who uses it';
  end if;
  select e.id into v_mine from public.employees e
  where e.organization_id = v_asset.organization_id and e.user_id = auth.uid() and e.is_active;
  if not v_manager and v_mine is distinct from v_asset.assigned_employee_id then
    raise exception 'You can only send this request for an asset that is assigned to you';
  end if;
  if v_asset.status = 'disposed' then
    raise exception 'This asset is disposed';
  end if;
  if exists (select 1 from public.item_requests r
             where r.asset_id = v_asset.id and r.kind = p_kind and r.status in ('pending', 'approved')) then
    raise exception 'This asset already has an open % request: wait until it is finished', p_kind;
  end if;

  -- Section D.
  if coalesce(cardinality(p_reasons), 0) = 0 then
    raise exception 'Tick at least one reason';
  end if;
  if not (p_reasons <@ case p_kind when 'replacement' then array['damaged', 'lost', 'worn_out', 'other']
                                   else array['ram', 'storage', 'software', 'other'] end) then
    raise exception 'Unknown reason for this kind of request';
  end if;
  if 'other' = any (p_reasons) and coalesce(btrim(p_reason_other), '') = '' then
    raise exception 'Say what the "Other" reason is';
  end if;

  -- Section E: keep only the known fields of each row, trimmed and checked.
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Add at least one row to the table';
  end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty := coalesce(nullif(v_item ->> 'qty', '')::integer, 1);
    if v_qty < 1 or v_qty > 99 then
      raise exception 'Quantity must be between 1 and 99';
    end if;
    if p_kind = 'replacement' then
      if coalesce(btrim(v_item ->> 'description'), '') = '' then continue; end if;   -- empty row: skip
      v_items := v_items || jsonb_build_array(jsonb_build_object(
        'description', left(btrim(v_item ->> 'description'), 200),
        'qty', v_qty,
        'old_returned', coalesce((v_item ->> 'old_returned')::boolean, false)));
    else
      if coalesce(btrim(v_item ->> 'component'), '') = '' then continue; end if;
      if coalesce(btrim(v_item ->> 'requested'), '') = '' then
        raise exception 'Fill in the requested specification for %', btrim(v_item ->> 'component');
      end if;
      v_items := v_items || jsonb_build_array(jsonb_build_object(
        'component', left(btrim(v_item ->> 'component'), 100),
        'current', left(coalesce(btrim(v_item ->> 'current'), ''), 200),
        'requested', left(btrim(v_item ->> 'requested'), 200),
        'qty', v_qty));
    end if;
  end loop;
  if jsonb_array_length(v_items) = 0 then
    raise exception 'Add at least one row to the table';
  end if;
  if jsonb_array_length(v_items) > 6 then
    raise exception 'At most 6 rows';
  end if;
  if coalesce(btrim(p_problem), '') = '' then
    raise exception '%', case p_kind when 'replacement' then 'Describe the problem' else 'Give the reason for the upgrade' end;
  end if;

  -- The next form number for this company and kind (the lock makes two
  -- requests at the same moment wait for each other instead of getting the same number).
  perform pg_advisory_xact_lock(hashtext('item_requests:' || v_asset.organization_id::text || ':' || p_kind::text));
  select coalesce(max(r.request_no), 0) + 1 into v_no
  from public.item_requests r where r.organization_id = v_asset.organization_id and r.kind = p_kind;

  insert into public.item_requests (organization_id, kind, request_no, asset_id, employee_id, requested_by,
                                    reasons, reason_other, items, problem)
  values (v_asset.organization_id, p_kind, v_no, v_asset.id, v_asset.assigned_employee_id, auth.uid(),
          (select array_agg(distinct x) from unnest(p_reasons) x),
          nullif(btrim(p_reason_other), ''), v_items, btrim(p_problem))
  returning id into v_id;
  return v_id;
end;
$$;

-- 2. Approve or reject a waiting request (Administrator / ICT Officer; reject needs a reason).
create or replace function public.review_item_request(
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
  v_req public.item_requests;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  select * into v_req from public.item_requests where id = p_request_id for update;
  if not found or not public.has_org_role(v_req.organization_id, array['admin', 'asset_manager']::public.org_role[]) then
    raise exception 'Request not found, or you are not allowed to decide on it' using errcode = '42501';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'This request is already %', v_req.status;
  end if;
  if not coalesce(p_approve, false) and coalesce(btrim(p_notes), '') = '' then
    raise exception 'Say why the request is rejected';
  end if;

  update public.item_requests
     set status = case when p_approve then 'approved' else 'rejected' end::public.item_request_status,
         reviewed_by = auth.uid(),
         reviewed_at = now(),
         review_notes = nullif(btrim(p_notes), '')
   where id = v_req.id;
end;
$$;

-- 3. The work is done: fill section F (Administrator / ICT Officer, approved requests only).
create or replace function public.complete_item_request(
  p_request_id       uuid,
  p_method           text,      -- 'stock' (from the IT Store) or 'purchase' (bought new)
  p_new_serial       text,
  p_completed_on     date,
  p_old_item_action  text,      -- replacement: disposed / repair / it_store · upgrade: it_store / disposed / spare
  p_compatibility    boolean,   -- upgrade only: compatibility checked?
  p_remarks          text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.item_requests;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  select * into v_req from public.item_requests where id = p_request_id for update;
  if not found or not public.has_org_role(v_req.organization_id, array['admin', 'asset_manager']::public.org_role[]) then
    raise exception 'Request not found, or you are not allowed to complete it' using errcode = '42501';
  end if;
  if v_req.status <> 'approved' then
    raise exception 'Only an approved request can be completed (this one is %)', v_req.status;
  end if;
  if p_method is null or p_method not in ('stock', 'purchase') then
    raise exception 'Choose where the new item comes from';
  end if;
  if p_old_item_action is null
     or (v_req.kind = 'replacement' and p_old_item_action not in ('disposed', 'repair', 'it_store'))
     or (v_req.kind = 'upgrade' and p_old_item_action not in ('it_store', 'disposed', 'spare')) then
    raise exception 'Choose what happened to the old item';
  end if;
  if v_req.kind = 'upgrade' and p_compatibility is null then
    raise exception 'Say whether compatibility was checked';
  end if;
  if p_completed_on is null or p_completed_on > current_date then
    raise exception 'Enter the date it was done (not in the future)';
  end if;

  update public.item_requests
     set status = 'completed',
         fulfil_method = p_method,
         new_serial = nullif(btrim(p_new_serial), ''),
         completed_on = p_completed_on,
         old_item_action = p_old_item_action,
         compatibility_checked = case when v_req.kind = 'upgrade' then p_compatibility end,
         remarks = nullif(btrim(p_remarks), ''),
         completed_by = auth.uid()
   where id = v_req.id;
end;
$$;

-- 4. Cancel: the applicant / the person who sent it while waiting,
--    an Administrator / ICT Officer while waiting or approved.
create or replace function public.cancel_item_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req     public.item_requests;
  v_manager boolean;
  v_mine    boolean;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  select * into v_req from public.item_requests where id = p_request_id for update;
  if not found or not public.is_org_member(v_req.organization_id) then
    raise exception 'Request not found' using errcode = '42501';
  end if;
  v_manager := public.has_org_role(v_req.organization_id, array['admin', 'asset_manager']::public.org_role[]);
  v_mine := v_req.requested_by = auth.uid()
    or exists (select 1 from public.employees e where e.id = v_req.employee_id and e.user_id = auth.uid());
  if not (v_manager or v_mine) then
    raise exception 'You are not allowed to cancel this request' using errcode = '42501';
  end if;
  if v_req.status = 'approved' and not v_manager then
    raise exception 'This request is already approved: ask the ICT team to cancel it';
  end if;
  if v_req.status not in ('pending', 'approved') then
    raise exception 'This request is already %', v_req.status;
  end if;

  update public.item_requests set status = 'cancelled', cancelled_by = auth.uid() where id = v_req.id;
end;
$$;

-- 5. Requests with everything the pages and the printed form show (names,
--    asset details, department). Staff may no longer be able to read the asset
--    itself (after a move), so this function adds these fields. It returns only
--    the requests the caller may see (same rule as the RLS policy above).
--    p_request_id = null -> all visible requests (newest first), else just that one.
create or replace function public.item_request_list(p_request_id uuid default null)
returns table (
  id              uuid,
  kind            public.item_request_kind,
  request_no      integer,
  status          public.item_request_status,
  reasons         text[],
  reason_other    text,
  items           jsonb,
  problem         text,
  review_notes    text,
  fulfil_method   text,
  new_serial      text,
  completed_on    date,
  old_item_action text,
  compatibility_checked boolean,
  remarks         text,
  created_at      timestamptz,
  reviewed_at     timestamptz,
  requested_by    uuid,
  requester_name  text,
  reviewer_name   text,
  completer_name  text,
  applicant_user  uuid,
  company_name    text,
  employee_name   text,
  staff_no        text,
  job_title       text,
  department      text,
  email           text,
  asset_id        uuid,
  asset_tag       text,
  asset_name      text,
  serial_number   text,
  category        text,
  section         public.asset_section,
  brand           text,
  model           text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.kind, r.request_no, r.status, r.reasons, r.reason_other, r.items, r.problem, r.review_notes,
         r.fulfil_method, r.new_serial, r.completed_on, r.old_item_action, r.compatibility_checked, r.remarks,
         r.created_at, r.reviewed_at, r.requested_by,
         public.display_name(r.requested_by), public.display_name(r.reviewed_by), public.display_name(r.completed_by),
         e.user_id, o.name,
         e.full_name, e.staff_no, e.job_title, d.name, coalesce(e.email, p.email),
         a.id, a.asset_tag, a.name, a.serial_number, c.name, c.section, b.name, m.name
  from public.item_requests r
  join public.organizations o on o.id = r.organization_id
  join public.assets a on a.id = r.asset_id
  join public.employees e on e.id = r.employee_id
  left join public.departments d on d.id = e.department_id
  left join public.asset_categories c on c.id = a.category_id
  left join public.brands b on b.id = a.brand_id
  left join public.models m on m.id = a.model_id
  left join public.profiles p on p.id = e.user_id
  where (p_request_id is null or r.id = p_request_id)
    and public.is_org_member(r.organization_id)
    and (r.requested_by = (select auth.uid())
         or e.user_id = (select auth.uid())
         or public.has_org_role(r.organization_id, array['admin', 'asset_manager', 'viewer', 'auditor']::public.org_role[]))
  order by r.created_at desc
  limit 500;
$$;

revoke execute on function public.submit_item_request(public.item_request_kind, uuid, text[], text, jsonb, text) from public, anon;
revoke execute on function public.review_item_request(uuid, boolean, text) from public, anon;
revoke execute on function public.complete_item_request(uuid, text, text, date, text, boolean, text) from public, anon;
revoke execute on function public.cancel_item_request(uuid) from public, anon;
revoke execute on function public.item_request_list(uuid) from public, anon;
grant execute on function public.submit_item_request(public.item_request_kind, uuid, text[], text, jsonb, text) to authenticated;
grant execute on function public.review_item_request(uuid, boolean, text) to authenticated;
grant execute on function public.complete_item_request(uuid, text, text, date, text, boolean, text) to authenticated;
grant execute on function public.cancel_item_request(uuid) to authenticated;
grant execute on function public.item_request_list(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Notifications (written by this trigger only)
--   new request → Administrators + ICT Officers (not the sender)
--   approved / rejected / completed → the sender and the applicant;
--   the "please check" messages are archived once it is decided.
-- -----------------------------------------------------------------------------
create or replace function public.notify_item_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset     text;
  v_what      text := case new.kind when 'replacement' then 'Replacement item request' else 'Upgrade request' end;
  v_link      text := '/item-requests/' || new.id;
  v_applicant uuid;
  v_title     text;
  v_body      text;
begin
  select a.asset_tag || ' · ' || a.name into v_asset from public.assets a where a.id = new.asset_id;
  v_asset := coalesce(v_asset, 'An asset');

  if tg_op = 'INSERT' then
    perform public.notify_roles(
      new.organization_id, array['admin', 'asset_manager']::public.org_role[], array[new.requested_by],
      'item_request', v_what || ' waiting',
      v_asset || ' · from ' || public.display_name(new.requested_by), v_link, new.id);
    return new;
  end if;

  if new.status = old.status then
    return new;
  end if;
  if old.status = 'pending' then
    perform public.archive_notifications(new.id, array['item_request']::public.notification_kind[]);
  end if;

  if new.status = 'approved' then
    v_title := v_what || ' approved';
    v_body := v_asset || ' · the ICT team will prepare it.';
  elsif new.status = 'rejected' then
    v_title := v_what || ' rejected';
    v_body := v_asset || coalesce(' · ' || new.review_notes, '');
  elsif new.status = 'completed' then
    v_title := v_what || ' completed';
    v_body := v_asset || ' · done. Print the form, sign it and give it to your Head of Department.';
  else
    return new;   -- cancelled: nothing to tell
  end if;

  -- The sender, and the applicant if that is someone else (ICT sent it for them).
  -- Nobody is told about their own action.
  select e.user_id into v_applicant from public.employees e where e.id = new.employee_id;
  if new.requested_by is not null and new.requested_by is distinct from auth.uid() then
    perform public.notify_user(new.organization_id, new.requested_by, 'item_request_decided', v_title, v_body, v_link, new.id);
  end if;
  if v_applicant is not null and v_applicant is distinct from new.requested_by and v_applicant is distinct from auth.uid() then
    perform public.notify_user(new.organization_id, v_applicant, 'item_request_decided', v_title, v_body, v_link, new.id);
  end if;
  return new;
end;
$$;

create trigger notify_item_request
  after insert or update of status on public.item_requests
  for each row execute function public.notify_item_request();
revoke execute on function public.notify_item_request() from public, anon, authenticated;
