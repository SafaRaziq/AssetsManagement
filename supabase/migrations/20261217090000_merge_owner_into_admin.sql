-- =============================================================================
-- Merge "Administrator (Owner)" into "Administrator" (2026-12-17)
--
-- The system now has 5 roles: Administrator, ICT Officer, Staff,
-- Management / Viewer and Auditor. Every Administrator can do what the Owner
-- could (including managing other Administrators and deleting the company).
--
-- Why the enum value 'owner' is not dropped: Postgres cannot remove a value
-- from an enum without re-creating the type and every column, function and
-- policy that uses it. Instead we move every owner to 'admin' and add CHECK
-- constraints so 'owner' can never be stored again. Old policies that list
-- array['owner', 'admin'] keep working unchanged ('owner' simply never matches).
-- =============================================================================

-- 1. "Keep at least one active owner" becomes "keep at least one active
--    Administrator". Replaced FIRST, so step 2 (owner -> admin) is allowed.
create or replace function public.ensure_owner_remains()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Only relevant when an active Administrator is removed, demoted or suspended.
  if old.role <> 'admin' or old.status <> 'active' then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and new.role = 'admin' and new.status = 'active' then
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
      and m.role = 'admin'
      and m.status = 'active'
  ) then
    raise exception 'The company must keep at least one active Administrator';
  end if;

  return coalesce(new, old);
end;
$$;

-- 2. Existing owners become Administrators (also pending invitations and
--    answered sign-up requests that gave the owner role).
update public.organization_members set role = 'admin' where role = 'owner';
update public.invitations set role = 'admin' where role = 'owner';
update public.access_requests set approved_role = 'admin' where approved_role = 'owner';

-- 3. 'owner' can never be stored again. (is distinct from: never NULL, see CLAUDE.md.)
alter table public.organization_members
  add constraint organization_members_no_owner check (role is distinct from 'owner');
alter table public.invitations
  add constraint invitations_no_owner check (role is distinct from 'owner');
alter table public.access_requests
  add constraint access_requests_no_owner check (approved_role is distinct from 'owner');

-- 4. The person who sets up the company becomes an Administrator.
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
  values (v_org_id, v_user_id, 'admin');

  return v_org_id;
end;
$$;

-- 5. Policies that treated the Owner differently: now any Administrator.
drop policy "organizations: owner can delete" on public.organizations;
create policy "organizations: admin can delete"
  on public.organizations for delete to authenticated
  using (public.has_org_role(id, array['admin']::public.org_role[]));

drop policy "members: owner/admin can update" on public.organization_members;
create policy "members: admin can update"
  on public.organization_members for update to authenticated
  using (public.has_org_role(organization_id, array['admin']::public.org_role[]))
  with check (public.has_org_role(organization_id, array['admin']::public.org_role[]));

drop policy "members: owner/admin can remove, users can leave" on public.organization_members;
create policy "members: admin can remove, users can leave"
  on public.organization_members for delete to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_org_role(organization_id, array['admin']::public.org_role[])
  );

drop policy "invitations: owner/admin can create" on public.invitations;
create policy "invitations: admin can create"
  on public.invitations for insert to authenticated
  with check (
    invited_by = (select auth.uid())
    and public.has_org_role(organization_id, array['admin']::public.org_role[])
  );

-- 6. Label used in notifications.
create or replace function public.role_label(p_role public.org_role)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_role
    when 'owner' then 'Administrator'   -- old value, no longer used
    when 'admin' then 'Administrator'
    when 'asset_manager' then 'ICT Officer'
    when 'staff' then 'Staff'
    when 'viewer' then 'Management / Viewer'
    when 'auditor' then 'Auditor'
  end;
$$;
