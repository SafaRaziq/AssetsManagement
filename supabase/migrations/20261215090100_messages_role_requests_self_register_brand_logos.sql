-- =============================================================================
-- 2026-12-15, four features asked for by the student:
--   1. Administrators send messages to members (they arrive as notifications).
--   2. Members (e.g. Staff) ask for another role; an Administrator approves or declines.
--   3. A member without a staff record registers their own (name, job title,
--      department, location); it appears under Master data → Employees.
--   4. Brands get a small logo (private Storage bucket "brand-logos").
-- (Company settings for Administrators + ICT Officers only is a page rule in the
--  app; the organizations table stays readable by members: every page needs the name.)
-- =============================================================================

-- Names of the roles as users see them (same as ROLE_LABELS in lib/permissions.ts).
create or replace function public.role_label(p_role public.org_role)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_role
    when 'owner' then 'Administrator (Owner)'
    when 'admin' then 'Administrator'
    when 'asset_manager' then 'ICT Officer'
    when 'staff' then 'Staff'
    when 'viewer' then 'Management / Viewer'
    when 'auditor' then 'Auditor'
  end;
$$;

-- Display name of a user: full name, or the e-mail when no name was given.
create or replace function public.display_name(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(p.full_name), ''), p.email) from public.profiles p where p.id = p_user;
$$;
revoke execute on function public.display_name(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1. Messages from Administrators
-- -----------------------------------------------------------------------------
-- send_message(): Owner/Admin writes to ONE person (p_to_user), everyone with
-- ONE role (p_to_role), or everyone (both NULL). The sender gets no copy.
-- Returns how many people received it.
create or replace function public.send_message(
  p_title   text,
  p_body    text,
  p_to_user uuid default null,
  p_to_role public.org_role default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_org_id  uuid;
  v_title   text := btrim(coalesce(p_title, ''));
  v_body    text := btrim(coalesce(p_body, ''));
  v_count   integer;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  select o.id into v_org_id from public.organizations o limit 1;
  if v_org_id is null or not public.has_org_role(v_org_id, array['owner', 'admin']::public.org_role[]) then
    raise exception 'Only Administrators can send messages' using errcode = '42501';
  end if;
  if char_length(v_title) not between 1 and 120 then
    raise exception 'The subject must be 1 to 120 characters';
  end if;
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'The message must be 1 to 2000 characters';
  end if;

  insert into public.notifications (organization_id, user_id, kind, title, body, link)
  select m.organization_id, m.user_id, 'message', v_title,
         v_body || E'\n\nFrom ' || coalesce(public.display_name(v_user_id), 'an Administrator'),
         '/notifications'
  from public.organization_members m
  where m.organization_id = v_org_id
    and m.status = 'active'
    and m.user_id <> v_user_id
    and (p_to_user is null or m.user_id = p_to_user)
    and (p_to_role is null or m.role = p_to_role);
  get diagnostics v_count = row_count;

  if v_count = 0 then
    raise exception 'Nobody matches these recipients';
  end if;
  return v_count;
end;
$$;
revoke execute on function public.send_message(text, text, uuid, public.org_role) from public, anon;
grant execute on function public.send_message(text, text, uuid, public.org_role) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Role requests: "please give me another role"
-- -----------------------------------------------------------------------------
create table public.role_requests (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null,
  user_id          uuid not null,
  role_before      public.org_role not null,             -- role when asking (for the record)
  requested_role   public.org_role not null check (requested_role <> 'owner'),
  reason           text not null default '' check (char_length(reason) <= 500),
  status           public.access_request_status not null default 'pending',
  decided_by       uuid references public.profiles (id) on delete set null,
  decided_at       timestamptz,
  decision_note    text check (decision_note is null or char_length(decision_note) <= 500),
  created_at       timestamptz not null default now(),
  check (requested_role <> role_before),
  -- Removing the member removes their requests.
  foreign key (organization_id, user_id)
    references public.organization_members (organization_id, user_id) on delete cascade
);
-- At most ONE open request per person.
create unique index role_requests_one_pending on public.role_requests (organization_id, user_id) where status = 'pending';
create index role_requests_user_idx on public.role_requests (user_id, created_at desc);
comment on table public.role_requests is
  'A member asks for another role; an Owner/Admin approves (role changes) or declines.';

create trigger prevent_org_change before update on public.role_requests
  for each row execute function public.prevent_org_change();

-- Read only; every change goes through the functions below.
revoke all on public.role_requests from anon, authenticated;
grant select on public.role_requests to authenticated;
alter table public.role_requests enable row level security;

create policy "role_requests: own requests or owner/admin"
  on public.role_requests for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[])
  );

-- request_role(): an active member who is not an Administrator asks for p_role.
create or replace function public.request_role(p_role public.org_role, p_reason text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_member  public.organization_members%rowtype;
  v_id      uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  select m.* into v_member
  from public.organization_members m
  where m.user_id = v_user_id and m.status = 'active'
  limit 1;
  if not found then
    raise exception 'You are not an active member' using errcode = '42501';
  end if;
  if v_member.role in ('owner', 'admin') then
    raise exception 'Administrators change roles on Users & members';
  end if;
  if p_role is null or p_role = 'owner' then
    raise exception 'Choose a role you can ask for';
  end if;
  if p_role = v_member.role then
    raise exception 'You already have this role';
  end if;
  if exists (select 1 from public.role_requests r
             where r.organization_id = v_member.organization_id and r.user_id = v_user_id and r.status = 'pending') then
    raise exception 'You already have a request waiting for approval';
  end if;

  insert into public.role_requests (organization_id, user_id, role_before, requested_role, reason)
  values (v_member.organization_id, v_user_id, v_member.role, p_role, left(btrim(coalesce(p_reason, '')), 500))
  returning id into v_id;
  return v_id;
end;
$$;

-- decide_role_request(): Owner/Admin approves (the member gets the role) or declines.
create or replace function public.decide_role_request(p_request_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_request public.role_requests%rowtype;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select * into v_request from public.role_requests where id = p_request_id for update;
  if not found or not public.has_org_role(v_request.organization_id, array['owner', 'admin']::public.org_role[]) then
    raise exception 'Role request not found';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'This request was already %', v_request.status;
  end if;
  if v_request.user_id = v_user_id then
    raise exception 'You cannot decide your own request';
  end if;

  if p_approve then
    update public.organization_members
       set role = v_request.requested_role
     where organization_id = v_request.organization_id and user_id = v_request.user_id;
  end if;

  update public.role_requests
     set status = case when p_approve then 'approved' else 'rejected' end::public.access_request_status,
         decided_by = v_user_id,
         decided_at = now(),
         decision_note = nullif(left(btrim(coalesce(p_note, '')), 500), '')
   where id = v_request.id;
end;
$$;

revoke execute on function public.request_role(public.org_role, text) from public, anon;
revoke execute on function public.decide_role_request(uuid, boolean, text) from public, anon;
grant execute on function public.request_role(public.org_role, text) to authenticated;
grant execute on function public.decide_role_request(uuid, boolean, text) to authenticated;

-- Notifications for role requests: new → Administrators; decided → archive those
-- and tell the person who asked.
create or replace function public.notify_role_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify_roles(
      new.organization_id, array['owner', 'admin']::public.org_role[], array[new.user_id],
      'role_request', 'Role change request',
      coalesce(public.display_name(new.user_id), 'Someone') || ' asks to become ' || public.role_label(new.requested_role)
        || ' (now ' || public.role_label(new.role_before) || ').'
        || coalesce(' Reason: ' || nullif(new.reason, ''), ''),
      '/settings/members', new.id);
  elsif old.status = 'pending' and new.status <> 'pending' then
    perform public.archive_notifications(new.id, array['role_request']::public.notification_kind[]);
    perform public.notify_user(
      new.organization_id, new.user_id, 'role_request_decided',
      case when new.status = 'approved' then 'Role request approved' else 'Role request declined' end,
      case when new.status = 'approved'
           then 'You are now ' || public.role_label(new.requested_role) || '.'
           else 'You stay ' || public.role_label(new.role_before) || '.' end
        || coalesce(' Note: ' || new.decision_note, ''),
      '/settings/profile', new.id);
  end if;
  return new;
end;
$$;

create trigger notify_role_request
  after insert or update of status on public.role_requests
  for each row execute function public.notify_role_request();
revoke execute on function public.notify_role_request() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Register my own staff record
-- -----------------------------------------------------------------------------
-- register_my_employee(): any active member whose login has no staff record yet
-- creates one, linked to their login, with their login e-mail. Staff number and
-- the rest are filled in later by an Administrator / ICT Officer.
create or replace function public.register_my_employee(
  p_full_name     text,
  p_job_title     text,
  p_department_id uuid,
  p_location_id   uuid,
  p_phone         text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_org_id  uuid;
  v_name    text := btrim(coalesce(p_full_name, ''));
  v_job     text := btrim(coalesce(p_job_title, ''));
  v_email   text;
  v_id      uuid;
  v_dept    text;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  select m.organization_id into v_org_id
  from public.organization_members m
  where m.user_id = v_user_id and m.status = 'active'
  limit 1;
  if v_org_id is null then
    raise exception 'You are not an active member' using errcode = '42501';
  end if;
  if exists (select 1 from public.employees e where e.organization_id = v_org_id and e.user_id = v_user_id) then
    raise exception 'You already have a staff record';
  end if;
  if char_length(v_name) not between 1 and 200 then
    raise exception 'Enter your full name';
  end if;
  if char_length(v_job) not between 1 and 100 then
    raise exception 'Enter your job title';
  end if;
  -- Department and location must be active ones of this company.
  select d.name into v_dept from public.departments d
  where d.id = p_department_id and d.organization_id = v_org_id and d.is_active;
  if v_dept is null then
    raise exception 'Choose your department';
  end if;
  if not exists (select 1 from public.locations l
                 where l.id = p_location_id and l.organization_id = v_org_id and l.is_active) then
    raise exception 'Choose your location';
  end if;

  select p.email into v_email from public.profiles p where p.id = v_user_id;

  insert into public.employees (organization_id, full_name, email, phone, job_title, department_id, location_id, user_id)
  values (v_org_id, v_name,
          case when v_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then v_email end,
          nullif(left(btrim(coalesce(p_phone, '')), 50), ''),
          v_job, p_department_id, p_location_id, v_user_id)
  returning id into v_id;

  -- Tell the people who keep the staff list, so they can add the staff number.
  perform public.notify_roles(
    v_org_id, array['owner', 'admin', 'asset_manager']::public.org_role[], array[v_user_id],
    'employee_registered', 'New staff record',
    v_name || ' registered as ' || v_job || ', ' || v_dept || '. Add a staff number if needed.',
    '/master-data/employees', v_id);
  return v_id;
end;
$$;
revoke execute on function public.register_my_employee(text, text, uuid, uuid, text) from public, anon;
grant execute on function public.register_my_employee(text, text, uuid, uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Brand logos
-- -----------------------------------------------------------------------------
alter table public.brands
  add column logo_path text check (logo_path is null or char_length(logo_path) <= 300);
comment on column public.brands.logo_path is 'Path of the logo in the Storage bucket "brand-logos": {org id}/{brand id}/{file}';
grant update (logo_path) on public.brands to authenticated;  -- the brands RLS policies still decide who

-- Private bucket, small images only. Path: {organization_id}/{brand_id}/{file name}
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-logos', 'brand-logos', false, 1048576,  -- 1 MB
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Members of the company may see the logos (always write objects.name: see Phase 3 fix).
create policy "brand-logos: members can read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'brand-logos'
    and exists (select 1 from public.organizations o
                where o.id::text = (storage.foldername(objects.name))[1]
                  and public.is_org_member(o.id))
  );

-- Upload / replace / delete: Owner, Admin, ICT Officer, and only into a folder of an existing brand.
create policy "brand-logos: managers can upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'brand-logos'
    and exists (select 1 from public.brands b
                where b.organization_id::text = (storage.foldername(objects.name))[1]
                  and b.id::text = (storage.foldername(objects.name))[2]
                  and public.has_org_role(b.organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]))
  );

create policy "brand-logos: managers can update"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'brand-logos'
    and exists (select 1 from public.organizations o
                where o.id::text = (storage.foldername(objects.name))[1]
                  and public.has_org_role(o.id, array['owner', 'admin', 'asset_manager']::public.org_role[]))
  );

create policy "brand-logos: managers can delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'brand-logos'
    and exists (select 1 from public.organizations o
                where o.id::text = (storage.foldername(objects.name))[1]
                  and public.has_org_role(o.id, array['owner', 'admin', 'asset_manager']::public.org_role[]))
  );
