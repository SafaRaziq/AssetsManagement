-- =============================================================================
-- Phase 1: multi-tenancy core
--   profiles, organizations, organization_members, invitations
--   + helper functions used by every RLS policy in the whole system
--   + RPC functions for onboarding and invitations
--
-- Security model in one sentence:
--   A user can only see / change rows of organizations in which they have an
--   ACTIVE membership, and only with a role that is allowed to do so.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Enumerated types
-- -----------------------------------------------------------------------------
create type public.org_role as enum ('owner', 'admin', 'asset_manager', 'staff');
create type public.member_status as enum ('active', 'suspended');
create type public.invitation_status as enum ('pending', 'accepted', 'revoked', 'expired');

-- -----------------------------------------------------------------------------
-- 2. Generic trigger functions (reused by later phases)
-- -----------------------------------------------------------------------------

-- Keeps updated_at current on every UPDATE.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- A row can never be moved to another organization (tenant).
create or replace function public.prevent_org_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id is distinct from old.organization_id then
    raise exception 'organization_id cannot be changed';
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Tables
-- -----------------------------------------------------------------------------

-- 3.1 profiles: one row per user, mirrors auth.users (created by trigger below)
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  email       text not null,
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.profiles is 'Public profile of each user (one per auth.users row).';

-- 3.2 organizations: one row per tenant (company)
create table public.organizations (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null check (char_length(btrim(name)) between 2 and 100),
  slug               text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  asset_tag_prefix   text not null default 'AST' check (asset_tag_prefix ~ '^[A-Z0-9]{1,10}$'),
  next_asset_number  integer not null default 1 check (next_asset_number > 0),
  currency           char(3) not null default 'MYR' check (currency ~ '^[A-Z]{3}$'),
  created_by         uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
comment on table public.organizations is 'Tenants. Every business table references this table.';

-- 3.3 organization_members: which user belongs to which organization, with which role
create table public.organization_members (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  role             public.org_role not null default 'staff',
  status           public.member_status not null default 'active',
  job_title        text check (job_title is null or char_length(job_title) <= 100),
  invited_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index organization_members_user_id_idx on public.organization_members (user_id);
comment on table public.organization_members is 'Membership + role of a user in an organization.';

-- 3.4 invitations: Owner/Admin invite a person by e-mail; the token is the secret in the link
create table public.invitations (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  email            text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role             public.org_role not null default 'staff',
  token            text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  status           public.invitation_status not null default 'pending',
  invited_by       uuid references public.profiles (id) on delete set null,
  expires_at       timestamptz not null default (now() + interval '7 days'),
  accepted_at      timestamptz,
  accepted_by      uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now()
);
-- Only one pending invitation per e-mail per organization.
create unique index invitations_one_pending_per_email
  on public.invitations (organization_id, email)
  where status = 'pending';
create index invitations_org_idx on public.invitations (organization_id);

-- -----------------------------------------------------------------------------
-- 4. Triggers
-- -----------------------------------------------------------------------------
create trigger set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.organizations
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.organization_members
  for each row execute function public.set_updated_at();

create trigger prevent_org_change before update on public.organization_members
  for each row execute function public.prevent_org_change();
create trigger prevent_org_change before update on public.invitations
  for each row execute function public.prevent_org_change();

-- 4.1 Create a profile automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4.2 Keep profiles.email in sync if a user changes their e-mail.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = lower(new.email) where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- 4.3 An organization must always keep at least one active owner.
create or replace function public.ensure_owner_remains()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Only relevant when an active owner is removed, demoted or suspended.
  if old.role <> 'owner' or old.status <> 'active' then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and new.role = 'owner' and new.status = 'active' then
    return new;
  end if;

  -- The whole organization is being deleted (cascade): allow it.
  if not exists (select 1 from public.organizations o where o.id = old.organization_id) then
    return coalesce(new, old);
  end if;

  if not exists (
    select 1
    from public.organization_members m
    where m.organization_id = old.organization_id
      and m.id <> old.id
      and m.role = 'owner'
      and m.status = 'active'
  ) then
    raise exception 'An organization must have at least one active owner';
  end if;

  return coalesce(new, old);
end;
$$;

create trigger ensure_owner_remains
  before update or delete on public.organization_members
  for each row execute function public.ensure_owner_remains();

-- -----------------------------------------------------------------------------
-- 5. RLS helper functions
--    SECURITY DEFINER = runs with the function owner's rights, so a policy on
--    organization_members can look at organization_members without causing
--    infinite recursion. search_path = '' prevents search-path hijacking.
-- -----------------------------------------------------------------------------

-- Is the current user an ACTIVE member of this organization?
create or replace function public.is_org_member(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = org_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

-- Does the current user have one of these roles in this organization?
create or replace function public.has_org_role(org_id uuid, roles public.org_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = org_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = any (roles)
  );
$$;

-- Do the current user and another user share at least one organization?
-- (Used so members can see each other's names, but not strangers'.)
create or replace function public.shares_org_with(other_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members me
    join public.organization_members them
      on them.organization_id = me.organization_id
    where me.user_id = (select auth.uid())
      and me.status = 'active'
      and them.user_id = other_user
  );
$$;

-- -----------------------------------------------------------------------------
-- 6. RPC functions (called from the app with supabase.rpc(...))
-- -----------------------------------------------------------------------------

-- 6.1 Onboarding: create an organization and make the caller its Owner.
--     Done in one function so both inserts succeed or fail together.
create or replace function public.create_organization(
  p_name text,
  p_currency text default 'MYR',
  p_asset_tag_prefix text default 'AST'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_base    text;
  v_slug    text;
  v_org_id  uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  -- Build a URL-friendly unique slug from the name, e.g. "Acme Sdn Bhd" -> "acme-sdn-bhd".
  v_base := btrim(regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9]+', '-', 'g'), '-');
  if v_base = '' then
    v_base := 'org';
  end if;
  v_base := left(v_base, 40);
  v_slug := v_base;
  while exists (select 1 from public.organizations where slug = v_slug) loop
    v_slug := v_base || '-' || substr(md5(random()::text), 1, 4);
  end loop;

  insert into public.organizations (name, slug, currency, asset_tag_prefix, created_by)
  values (btrim(p_name), v_slug, upper(p_currency), upper(p_asset_tag_prefix), v_user_id)
  returning id into v_org_id;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org_id, v_user_id, 'owner');

  return v_org_id;
end;
$$;

-- 6.2 Public preview of an invitation (shown on /invite/[token] before login).
--     Knowing the random token is the permission; only harmless fields are returned.
create or replace function public.get_invitation(p_token text)
returns table (
  organization_name text,
  email text,
  role public.org_role,
  status public.invitation_status,
  expires_at timestamptz,
  invited_by_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    o.name,
    i.email,
    i.role,
    case
      when i.status = 'pending' and i.expires_at < now() then 'expired'::public.invitation_status
      else i.status
    end,
    i.expires_at,
    p.full_name
  from public.invitations i
  join public.organizations o on o.id = i.organization_id
  left join public.profiles p on p.id = i.invited_by
  where i.token = p_token;
$$;

-- 6.3 Accept an invitation: the logged-in user's e-mail must match the invitation.
create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id    uuid := auth.uid();
  v_user_email text;
  v_invite     public.invitations%rowtype;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_invite
  from public.invitations
  where token = p_token
  for update;                       -- lock the row: no double acceptance

  if not found then
    raise exception 'Invitation not found';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'This invitation is no longer valid (%)', v_invite.status;
  end if;
  if v_invite.expires_at < now() then
    raise exception 'This invitation has expired';
  end if;

  select lower(email) into v_user_email from auth.users where id = v_user_id;
  if v_user_email is distinct from v_invite.email then
    raise exception 'This invitation was sent to a different e-mail address';
  end if;

  insert into public.organization_members (organization_id, user_id, role, invited_by)
  values (v_invite.organization_id, v_user_id, v_invite.role, v_invite.invited_by)
  on conflict (organization_id, user_id) do nothing;   -- already a member: keep current role

  update public.invitations
  set status = 'accepted', accepted_at = now(), accepted_by = v_user_id
  where id = v_invite.id;

  return v_invite.organization_id;
end;
$$;

-- Who may call which function.
revoke execute on function public.create_organization(text, text, text) from public, anon;
revoke execute on function public.accept_invitation(text) from public, anon;
grant execute on function public.create_organization(text, text, text) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.get_invitation(text) to anon, authenticated;
-- Trigger functions are never called directly.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_user_email_change() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7. Table privileges (first gate) — RLS policies are the second gate.
--    Supabase grants everything to anon/authenticated by default; we narrow it
--    so clients can only touch the columns they are meant to change.
-- -----------------------------------------------------------------------------
revoke all on public.profiles, public.organizations, public.organization_members, public.invitations
  from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;

grant select, delete on public.organizations to authenticated;
grant update (name, currency, asset_tag_prefix) on public.organizations to authenticated;

grant select, delete on public.organization_members to authenticated;
grant update (role, status, job_title) on public.organization_members to authenticated;

grant select, delete on public.invitations to authenticated;
grant insert (organization_id, email, role, invited_by) on public.invitations to authenticated;
grant update (status) on public.invitations to authenticated;

-- -----------------------------------------------------------------------------
-- 8. Row Level Security policies
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.invitations enable row level security;

-- profiles ------------------------------------------------------------------
create policy "profiles: read self and co-members"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_org_with(id));

create policy "profiles: update self"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
-- No insert/delete policy: rows are created by the sign-up trigger and
-- deleted together with the auth user.

-- organizations ---------------------------------------------------------------
create policy "organizations: members can read"
  on public.organizations for select to authenticated
  using (public.is_org_member(id));

create policy "organizations: owner/admin can update"
  on public.organizations for update to authenticated
  using (public.has_org_role(id, array['owner', 'admin']::public.org_role[]))
  with check (public.has_org_role(id, array['owner', 'admin']::public.org_role[]));

create policy "organizations: owner can delete"
  on public.organizations for delete to authenticated
  using (public.has_org_role(id, array['owner']::public.org_role[]));
-- No insert policy: organizations are created only through create_organization().

-- organization_members -----------------------------------------------------------
create policy "members: members can read their organization's members"
  on public.organization_members for select to authenticated
  using (public.is_org_member(organization_id) or user_id = (select auth.uid()));

-- Owners can change anyone; Admins can change non-owners and can never
-- give anyone the owner role (WITH CHECK runs on the new row values).
create policy "members: owner/admin can update"
  on public.organization_members for update to authenticated
  using (
    public.has_org_role(organization_id, array['owner']::public.org_role[])
    or (public.has_org_role(organization_id, array['admin']::public.org_role[]) and role <> 'owner')
  )
  with check (
    public.has_org_role(organization_id, array['owner']::public.org_role[])
    or (public.has_org_role(organization_id, array['admin']::public.org_role[]) and role <> 'owner')
  );

-- Owner/Admin can remove members (Admin: not owners); anyone can leave.
create policy "members: owner/admin can remove, users can leave"
  on public.organization_members for delete to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_org_role(organization_id, array['owner']::public.org_role[])
    or (public.has_org_role(organization_id, array['admin']::public.org_role[]) and role <> 'owner')
  );
-- No insert policy: memberships are created only through create_organization()
-- and accept_invitation().

-- invitations ---------------------------------------------------------------------
create policy "invitations: owner/admin can read"
  on public.invitations for select to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[]));

-- Only Owners may invite another Owner.
create policy "invitations: owner/admin can create"
  on public.invitations for insert to authenticated
  with check (
    invited_by = (select auth.uid())
    and (
      public.has_org_role(organization_id, array['owner']::public.org_role[])
      or (public.has_org_role(organization_id, array['admin']::public.org_role[]) and role <> 'owner')
    )
  );

create policy "invitations: owner/admin can update"
  on public.invitations for update to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[]))
  with check (public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[]));

create policy "invitations: owner/admin can delete"
  on public.invitations for delete to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[]));
