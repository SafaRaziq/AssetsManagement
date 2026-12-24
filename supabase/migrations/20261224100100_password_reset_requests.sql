-- =============================================================================
-- Forgot password (step 2 of 2)
--
-- There is no e-mail in this system, so a forgotten password is reset by an
-- Administrator:
--   1. On the log-in page the user presses "Forgot password?" and types their
--      e-mail. request_password_reset() saves a request (only for an ACTIVE
--      member of the company; one open request per person).
--   2. A trigger notifies every Administrator (bell + Users & members).
--   3. The Administrator sets a new password (Server Action with the admin
--      client, app/(app)/settings/members/actions.ts) and tells the user; then
--      close_password_reset() marks the request done (or dismissed) and the
--      notifications move to Archived.
-- The answer on the log-in page is ALWAYS the same, so nobody can find out
-- which e-mail addresses have an account.
-- =============================================================================

create type public.password_reset_status as enum ('pending', 'done', 'dismissed');

create table public.password_reset_requests (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  -- Copied when they ask, so the list needs no extra look-up.
  full_name        text not null default '',
  email            text not null,
  status           public.password_reset_status not null default 'pending',
  handled_by       uuid references public.profiles (id) on delete set null,
  handled_at       timestamptz,
  created_at       timestamptz not null default now(),
  -- Pending <=> not handled yet. Both sides are true/false (never NULL), so this CHECK always decides.
  constraint password_reset_handled_when_closed check ((status = 'pending') = (handled_at is null))
);
-- At most ONE open request per person (asking twice does not make two).
create unique index password_reset_one_pending
  on public.password_reset_requests (organization_id, user_id) where status = 'pending';
comment on table public.password_reset_requests is
  'Forgot password: users ask on the log-in page, an Administrator sets a new password.';

create trigger prevent_org_change before update on public.password_reset_requests
  for each row execute function public.prevent_org_change();

-- Clients may only READ (Administrators). Every change goes through the functions below.
revoke all on public.password_reset_requests from anon, authenticated;
grant select on public.password_reset_requests to authenticated;

alter table public.password_reset_requests enable row level security;

create policy "password_reset_requests: administrators"
  on public.password_reset_requests for select to authenticated
  using (public.has_org_role(organization_id, array['admin']::public.org_role[]));

-- -----------------------------------------------------------------------------
-- 1. Ask (logged OUT, so anon may call it). Says nothing back on purpose.
-- -----------------------------------------------------------------------------
create or replace function public.request_password_reset(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_member record;
begin
  if v_email = '' or length(v_email) > 320 then
    return;
  end if;

  -- The active member with this e-mail (the company has one organization).
  select m.organization_id, m.user_id, coalesce(p.full_name, '') as full_name, p.email
    into v_member
  from public.profiles p
  join public.organization_members m on m.user_id = p.id and m.status = 'active'
  where lower(p.email) = v_email
  limit 1;

  if not found then
    return; -- unknown or suspended: do nothing, but say the same thing
  end if;

  -- One open request per person: asking again changes nothing.
  insert into public.password_reset_requests (organization_id, user_id, full_name, email)
  values (v_member.organization_id, v_member.user_id, v_member.full_name, v_member.email)
  on conflict (organization_id, user_id) where status = 'pending' do nothing;
end;
$$;

revoke all on function public.request_password_reset(text) from public;
grant execute on function public.request_password_reset(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Close the open request of one user: done (new password set) or dismissed.
--    Administrators only. Does nothing when the user has no open request
--    (e.g. the Administrator changed a password without being asked).
-- -----------------------------------------------------------------------------
create or replace function public.close_password_reset(p_user_id uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := (select o.id from public.organizations o limit 1);
begin
  if not public.has_org_role(v_org, array['admin']::public.org_role[]) then
    raise exception 'Only an Administrator can handle password reset requests';
  end if;

  update public.password_reset_requests r
     set status = case when p_done then 'done' else 'dismissed' end::public.password_reset_status,
         handled_by = (select auth.uid()),
         handled_at = now()
   where r.organization_id = v_org
     and r.user_id = p_user_id
     and r.status = 'pending';
end;
$$;

revoke all on function public.close_password_reset(uuid, boolean) from public, anon;
grant execute on function public.close_password_reset(uuid, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Notifications: new request -> Administrators; closed -> archived.
-- -----------------------------------------------------------------------------
create or replace function public.notify_password_reset()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform public.notify_roles(
      new.organization_id, array['admin']::public.org_role[], array[new.user_id],
      'password_reset',
      'Password reset requested',
      coalesce(nullif(btrim(new.full_name), ''), new.email) || ' (' || new.email || ') forgot their password. Set a new password and tell them.',
      '/settings/members',
      new.id);
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status <> 'pending' then
    perform public.archive_notifications(new.id, array['password_reset']::public.notification_kind[]);
  end if;
  return new;
end;
$$;

revoke all on function public.notify_password_reset() from public, anon, authenticated;

create trigger notify_password_reset
  after insert or update of status on public.password_reset_requests
  for each row execute function public.notify_password_reset();
