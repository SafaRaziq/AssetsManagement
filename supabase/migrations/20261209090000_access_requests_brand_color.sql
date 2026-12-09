-- =============================================================================
-- 1. Brand colour: Administrators pick the colour of the "fractal glass" design
--    on the landing page and the login / sign-up pages (Company settings).
-- 2. Self sign-up with approval: anyone may create an account on /signup, but it
--    has NO access to company data until an Administrator approves the request
--    and chooses the role (Users & members → Access requests).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. organizations.brand_color
-- -----------------------------------------------------------------------------
-- Stored as "#rrggbb" in lower case. The column is NOT NULL, so the CHECK can
-- never evaluate to NULL (a NULL CHECK result would count as "passed").
alter table public.organizations
  add column brand_color text not null default '#2563eb'
  check (brand_color ~ '^#[0-9a-f]{6}$');

-- Owners/Admins may already update organizations (existing policy); add the column.
grant update (brand_color) on public.organizations to authenticated;

-- Logged-out pages need the colour too, so get_company_info() returns it.
-- Its result columns change, so the function must be dropped and created again.
drop function public.get_company_info();

create function public.get_company_info()
returns table (name text, is_set_up boolean, brand_color text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select o.name from public.organizations o limit 1),
    exists (select 1 from public.organizations),
    coalesce((select o.brand_color from public.organizations o limit 1), '#2563eb');
$$;

revoke all on function public.get_company_info() from public;
grant execute on function public.get_company_info() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. access_requests: "please let me in", one row per user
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

-- -----------------------------------------------------------------------------
-- 3. request_access(): called by a logged-in user who is not a member yet.
--    Returns the request's status ('pending', or 'rejected' if declined before).
-- -----------------------------------------------------------------------------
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
    raise exception 'Not authenticated';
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

-- -----------------------------------------------------------------------------
-- 4. decide_access_request(): Owner/Admin approves (with a role) or rejects.
--    Same rule as invitations: only an Owner may give the owner role.
-- -----------------------------------------------------------------------------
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
    raise exception 'Not authenticated';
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
