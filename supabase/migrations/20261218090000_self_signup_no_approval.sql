-- =============================================================================
-- Self sign-up WITHOUT approval (2026-12-18, the student's choice).
--
-- Before: a new account made an access request and waited on /setup until an
-- Administrator approved it and chose a role (request_access(), 20261214090000).
-- Now: a new account joins the company straight away as STAFF. Staff only see
-- their own staff record, the assets they hold and the Asset requests page,
-- so nothing sensitive is opened up. An Administrator can give a higher role
-- later on Users & members (or the person asks for one on My profile).
--
-- The Administrators still get a notification "New user joined".
-- To keep someone out: SUSPEND them on Users & members. (A REMOVED person can
-- sign in and join again; a suspended one can't.)
--
-- request_access() / decide_access_request() and the access_requests table
-- stay (old requests, history); the app no longer calls request_access().
-- =============================================================================

create or replace function public.join_company()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_org_id  uuid;
  v_name    text;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select o.id into v_org_id from public.organizations o limit 1;
  if v_org_id is null then
    raise exception 'The company is not set up yet';
  end if;

  -- Already a member (also a SUSPENDED one): nothing changes here.
  if exists (select 1 from public.organization_members m
             where m.organization_id = v_org_id and m.user_id = v_user_id) then
    raise exception 'You already have an account in this company. Ask an administrator.';
  end if;
  -- An Administrator declined this person earlier: they stay out.
  if exists (select 1 from public.access_requests r
             where r.organization_id = v_org_id and r.user_id = v_user_id and r.status = 'rejected') then
    raise exception 'An administrator declined access for this account. Contact them if this is a mistake.';
  end if;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org_id, v_user_id, 'staff');

  -- An old waiting request (from before this change) is now done.
  update public.access_requests
     set status = 'approved', approved_role = 'staff', decided_at = now()
   where organization_id = v_org_id and user_id = v_user_id and status = 'pending';

  -- Tell the Administrators who joined.
  select coalesce(nullif(btrim(p.full_name), ''), p.email) || ' (' || p.email || ')' into v_name
  from public.profiles p where p.id = v_user_id;
  perform public.notify_roles(
    v_org_id, array['admin']::public.org_role[], array[v_user_id],
    'access_request', 'New user joined',
    coalesce(v_name, 'Someone') || ' signed up and joined as Staff. Change the role on Users & members if needed.',
    '/settings/members', v_user_id);

  return v_org_id;
end;
$$;

revoke execute on function public.join_company() from public, anon;
grant execute on function public.join_company() to authenticated;
