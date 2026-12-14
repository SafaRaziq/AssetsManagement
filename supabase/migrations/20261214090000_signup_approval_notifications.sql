-- =============================================================================
-- 1. Self sign-up with Administrator approval is back (2026-12-14, the student's
--    decision). NO e-mail step: the account is created already confirmed by the
--    sign-up Server Action, and the person waits until an Administrator approves
--    them and chooses their role (Users & members → Access requests).
-- 2. Notifications: a short inbox of IMPORTANT messages per user (the bell in
--    the top bar). The database writes them itself (triggers below), so no page
--    can forget to send one:
--      - a new user signed up               → every Administrator
--      - a disposal request is waiting      → every Administrator (not the requester)
--      - a disposal request was approved    → the requester + ICT Officers
--      - a disposal request was rejected    → the requester
--    When the thing has been handled (request approved / rejected / completed /
--    cancelled), the "please act" notifications for it are archived by themselves,
--    so the inbox only shows what still matters.
--    Every user can mark their own notifications read, archive, restore or delete them.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. access_requests: "please let me in", one row per user
--    (same design as 2026-12-09, removed 2026-12-11, now restored)
-- -----------------------------------------------------------------------------
create type public.access_request_status as enum ('pending', 'approved', 'rejected');

create table public.access_requests (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  -- Copied from the user's account when they ask, because Administrators cannot
  -- read the profiles of people who are not members yet (profiles RLS).
  full_name        text not null default '',
  email            text not null,
  status           public.access_request_status not null default 'pending',
  -- The role the Administrator chose when approving (NULL while pending / rejected).
  approved_role    public.org_role,
  decided_by       uuid references public.profiles (id) on delete set null,
  decided_at       timestamptz,
  created_at       timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index access_requests_pending_idx on public.access_requests (organization_id) where status = 'pending';
comment on table public.access_requests is
  'Self sign-ups waiting for an Administrator. Approving one creates the organization_members row.';

create trigger prevent_org_change before update on public.access_requests
  for each row execute function public.prevent_org_change();

-- Clients may only READ. Every change goes through the two functions below.
revoke all on public.access_requests from anon, authenticated;
grant select on public.access_requests to authenticated;

alter table public.access_requests enable row level security;

create policy "access_requests: own request or owner/admin"
  on public.access_requests for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[])
  );

-- request_access(): called by a logged-in user who is not a member yet (right
-- after signing up). Returns the status ('pending', or 'rejected' if declined before).
create or replace function public.request_access()
returns public.access_request_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_org_id  uuid;
  v_status  public.access_request_status;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select o.id into v_org_id from public.organizations o limit 1;
  if v_org_id is null then
    raise exception 'The company is not set up yet';
  end if;

  -- Members (also suspended ones) cannot use this to change their own access.
  if exists (select 1 from public.organization_members m
             where m.organization_id = v_org_id and m.user_id = v_user_id) then
    raise exception 'You already have an account in this company. Ask an administrator.';
  end if;

  insert into public.access_requests (organization_id, user_id, full_name, email)
  select v_org_id, p.id, p.full_name, p.email
  from public.profiles p
  where p.id = v_user_id
  -- Asked before: an APPROVED request whose member was later removed asks again;
  -- a REJECTED one stays rejected (no spamming the Administrators).
  on conflict (organization_id, user_id) do update
    set status = 'pending', approved_role = null, decided_by = null, decided_at = null, created_at = now()
    where public.access_requests.status = 'approved';

  select r.status into v_status
  from public.access_requests r
  where r.organization_id = v_org_id and r.user_id = v_user_id;
  return v_status;
end;
$$;

-- decide_access_request(): Owner/Admin approves (with a role) or rejects.
-- Same rule as invitations: only an Owner may give the owner role.
create or replace function public.decide_access_request(
  p_request_id uuid,
  p_approve boolean,
  p_role public.org_role default 'staff'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_request public.access_requests%rowtype;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select * into v_request
  from public.access_requests
  where id = p_request_id
  for update;                       -- lock the row: no double decision

  -- "Not found" also for people who may not see it, so nothing leaks.
  if not found or not public.has_org_role(v_request.organization_id, array['owner', 'admin']::public.org_role[]) then
    raise exception 'Access request not found';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'This request was already %', v_request.status;
  end if;

  if p_approve then
    if p_role is null then
      raise exception 'Choose a role';
    end if;
    if p_role = 'owner' and not public.has_org_role(v_request.organization_id, array['owner']::public.org_role[]) then
      raise exception 'Only an Owner can give the owner role';
    end if;

    insert into public.organization_members (organization_id, user_id, role, invited_by)
    values (v_request.organization_id, v_request.user_id, p_role, v_user_id)
    on conflict (organization_id, user_id) do nothing;
  end if;

  update public.access_requests
  set status = case when p_approve then 'approved' else 'rejected' end::public.access_request_status,
      approved_role = case when p_approve then p_role end,
      decided_by = v_user_id,
      decided_at = now()
  where id = v_request.id;
end;
$$;

revoke execute on function public.request_access() from public, anon;
revoke execute on function public.decide_access_request(uuid, boolean, public.org_role) from public, anon;
grant execute on function public.request_access() to authenticated;
grant execute on function public.decide_access_request(uuid, boolean, public.org_role) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. notifications: one row per message per person
-- -----------------------------------------------------------------------------
create type public.notification_kind as enum (
  'access_request',      -- a new user signed up and waits for approval
  'disposal_pending',    -- a disposal request waits for approval
  'disposal_approved',   -- a disposal request was approved: it can be completed
  'disposal_rejected'    -- a disposal request was rejected
);

create table public.notifications (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null,
  user_id          uuid not null,                 -- who receives it
  kind             public.notification_kind not null,
  title            text not null,
  body             text not null default '',
  link             text not null,                 -- page to open, e.g. /disposals/<id>
  source_id        uuid,                          -- the access request / disposal request it is about
  created_at       timestamptz not null default now(),
  read_at          timestamptz,                   -- NULL = unread (bold, counted on the bell)
  archived_at      timestamptz,                   -- NULL = in the inbox
  -- The receiver must be a member. Removing the member removes their notifications.
  foreign key (organization_id, user_id)
    references public.organization_members (organization_id, user_id) on delete cascade
);
create index notifications_inbox_idx on public.notifications (user_id, archived_at, created_at desc);
create index notifications_source_idx on public.notifications (source_id);
comment on table public.notifications is
  'Important messages per user (bell in the top bar). Written by triggers only; users read, archive or delete their own.';

create trigger prevent_org_change before update on public.notifications
  for each row execute function public.prevent_org_change();

-- Users READ their own, may only change read_at / archived_at, and may delete them.
-- They never INSERT: only the trigger functions below (security definer) do that.
revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at, archived_at) on public.notifications to authenticated;

alter table public.notifications enable row level security;

create policy "notifications: read own"
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

create policy "notifications: update own"
  on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "notifications: delete own"
  on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- 3. Helpers used by the triggers (not callable from the app)
-- -----------------------------------------------------------------------------

-- Send one notification to every ACTIVE member with one of p_roles,
-- except the people in p_skip (e.g. the person who caused it).
create or replace function public.notify_roles(
  p_org   uuid,
  p_roles public.org_role[],
  p_skip  uuid[],
  p_kind  public.notification_kind,
  p_title text,
  p_body  text,
  p_link  text,
  p_source uuid
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (organization_id, user_id, kind, title, body, link, source_id)
  select m.organization_id, m.user_id, p_kind, p_title, p_body, p_link, p_source
  from public.organization_members m
  where m.organization_id = p_org
    and m.status = 'active'
    and m.role = any (p_roles)
    -- array_remove: a NULL in the list (e.g. a deleted requester) must not hide everyone.
    and m.user_id <> all (array_remove(coalesce(p_skip, array[]::uuid[]), null));
$$;

-- Send one notification to ONE person (only if they are an active member).
create or replace function public.notify_user(
  p_org   uuid,
  p_user  uuid,
  p_kind  public.notification_kind,
  p_title text,
  p_body  text,
  p_link  text,
  p_source uuid
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (organization_id, user_id, kind, title, body, link, source_id)
  select m.organization_id, m.user_id, p_kind, p_title, p_body, p_link, p_source
  from public.organization_members m
  where m.organization_id = p_org and m.user_id = p_user and m.status = 'active';
$$;

-- The thing was handled: move its notifications of these kinds to "Archived" for everyone.
create or replace function public.archive_notifications(p_source uuid, p_kinds public.notification_kind[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications n
     set archived_at = now()
   where n.source_id = p_source
     and n.kind = any (p_kinds)
     and n.archived_at is null;
$$;

-- -----------------------------------------------------------------------------
-- 4. Triggers that write the notifications
-- -----------------------------------------------------------------------------

-- 4.1 Access requests: new sign-up → Administrators; decided → archive.
create or replace function public.notify_access_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status <> 'pending') then
    perform public.notify_roles(
      new.organization_id, array['owner', 'admin']::public.org_role[], array[]::uuid[],
      'access_request',
      'New user waiting for approval',
      coalesce(nullif(btrim(new.full_name), ''), new.email) || ' (' || new.email || ') signed up. Choose a role to let them in.',
      '/settings/members',
      new.id);
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status <> 'pending' then
    perform public.archive_notifications(new.id, array['access_request']::public.notification_kind[]);
  end if;
  return new;
end;
$$;

create trigger notify_access_request
  after insert or update of status on public.access_requests
  for each row execute function public.notify_access_request();

-- 4.2 Disposal requests: each step tells the people who must act next.
create or replace function public.notify_disposal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset text;
  v_who   text;
  v_link  text := '/disposals/' || new.id;
begin
  select a.asset_tag || ' · ' || a.name into v_asset from public.assets a where a.id = new.asset_id;
  v_asset := coalesce(v_asset, 'An asset');

  -- New request → every Administrator except the requester (they may not approve their own).
  if tg_op = 'INSERT' then
    select coalesce(nullif(btrim(p.full_name), ''), p.email) into v_who
    from public.profiles p where p.id = new.requested_by;
    perform public.notify_roles(
      new.organization_id, array['owner', 'admin']::public.org_role[], array[new.requested_by],
      'disposal_pending', 'Disposal waiting for approval',
      v_asset || ' · requested by ' || coalesce(v_who, 'someone'),
      v_link, new.id);
    return new;
  end if;

  if new.status = old.status then
    return new;
  end if;

  -- Reviewed: the "waiting for approval" messages are done.
  if old.status = 'pending' then
    perform public.archive_notifications(new.id, array['disposal_pending']::public.notification_kind[]);
  end if;

  if new.status = 'approved' then
    -- The requester and the ICT Officers (who complete it), not the approver.
    perform public.notify_user(
      new.organization_id, new.requested_by, 'disposal_approved', 'Disposal approved',
      v_asset || ' · dispose of it, then complete the request.', v_link, new.id);
    perform public.notify_roles(
      new.organization_id, array['asset_manager']::public.org_role[], array[new.requested_by, new.reviewed_by],
      'disposal_approved', 'Disposal approved',
      v_asset || ' · dispose of it, then complete the request.', v_link, new.id);
  elsif new.status = 'rejected' then
    perform public.notify_user(
      new.organization_id, new.requested_by, 'disposal_rejected', 'Disposal rejected',
      v_asset || coalesce(' · ' || new.review_notes, ''), v_link, new.id);
  elsif new.status in ('completed', 'cancelled') then
    perform public.archive_notifications(new.id, array['disposal_approved']::public.notification_kind[]);
  end if;
  return new;
end;
$$;

create trigger notify_disposal
  after insert or update of status on public.disposal_requests
  for each row execute function public.notify_disposal();

-- Nobody calls these directly: only the triggers above.
revoke execute on function public.notify_roles(uuid, public.org_role[], uuid[], public.notification_kind, text, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.notify_user(uuid, uuid, public.notification_kind, text, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.archive_notifications(uuid, public.notification_kind[]) from public, anon, authenticated;
revoke execute on function public.notify_access_request() from public, anon, authenticated;
revoke execute on function public.notify_disposal() from public, anon, authenticated;
