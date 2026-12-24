-- =============================================================================
-- Tests for "Forgot password" (2026-12-24): request_password_reset(),
-- close_password_reset(), the notifications and who may read the requests.
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(16);

-- Three test people: an Administrator, a Staff member who forgot their password, a suspended one.
insert into auth.users (id, email, raw_user_meta_data) values
  ('a2500000-0000-0000-0000-000000000001', 'p25.admin@test.com',     '{"full_name":"Test Admin"}'),
  ('a2500000-0000-0000-0000-000000000002', 'p25.forgot@test.com',    '{"full_name":"Forgetful Person"}'),
  ('a2500000-0000-0000-0000-000000000003', 'p25.suspended@test.com', '{"full_name":"Suspended Person"}');

select set_config('test.org', (select id::text from organizations limit 1), true);
insert into organization_members (organization_id, user_id, role, status) values
  (current_setting('test.org')::uuid, 'a2500000-0000-0000-0000-000000000001', 'admin', 'active'),
  (current_setting('test.org')::uuid, 'a2500000-0000-0000-0000-000000000002', 'staff', 'active'),
  (current_setting('test.org')::uuid, 'a2500000-0000-0000-0000-000000000003', 'staff', 'suspended');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('role', 'postgres', true);
    perform set_config('request.jwt.claims', '', true);
  else
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated, anon;

-- Counts read as the table owner (security definer), whatever role is active.
create function pg_temp.requests(uid uuid, st text) returns int language sql security definer as $$
  select count(*)::int from public.password_reset_requests where user_id = uid and status::text = st
$$;
create function pg_temp.notes(archived boolean) returns int language sql security definer as $$
  select count(*)::int from public.notifications n
  join public.password_reset_requests r on r.id = n.source_id
  where n.kind = 'password_reset' and r.user_id = 'a2500000-0000-0000-0000-000000000002'
    and n.user_id = 'a2500000-0000-0000-0000-000000000001'
    and (n.archived_at is not null) = archived
$$;
grant execute on function pg_temp.requests(uuid, text) to anon, authenticated;
grant execute on function pg_temp.notes(boolean) to anon, authenticated;

-- 1. Asking, logged out (anon)
select pg_temp.act_as(null);
set local role anon;
select lives_ok($$ select request_password_reset('  P25.Forgot@Test.com ') $$, 'a logged-out visitor can ask (spaces and capitals are ignored)');
select is(pg_temp.requests('a2500000-0000-0000-0000-000000000002', 'pending'), 1, 'one open request is saved');
select lives_ok($$ select request_password_reset('p25.forgot@test.com') $$, 'asking again is fine');
select is(pg_temp.requests('a2500000-0000-0000-0000-000000000002', 'pending'), 1, 'but still only ONE open request');
select lives_ok($$ select request_password_reset('nobody-p25@test.com') $$, 'an unknown e-mail gives no error (nothing to learn from the answer)');
select lives_ok($$ select request_password_reset('p25.suspended@test.com') $$, 'a suspended member gives no error either');
select is(pg_temp.requests('a2500000-0000-0000-0000-000000000003', 'pending'), 0, '... but no request is saved for them');
select throws_ok($$ select * from password_reset_requests $$, '42501', null, 'logged-out visitors cannot read the requests');
reset role;

-- 2. The Administrators are told
select is(pg_temp.notes(false), 1, 'the Administrator gets one notification');

-- 3. Who may read and close
select pg_temp.act_as('a2500000-0000-0000-0000-000000000002');
select is((select count(*)::int from password_reset_requests), 0, 'staff cannot read the requests (not even their own)');
select throws_ok($$ select close_password_reset('a2500000-0000-0000-0000-000000000002', true) $$, 'P0001',
  'Only an Administrator can handle password reset requests', 'staff cannot close a request');
select throws_ok($$ update password_reset_requests set status = 'done' $$, '42501', null, 'nobody can change a request directly');

select pg_temp.act_as('a2500000-0000-0000-0000-000000000001');
select ok((select count(*)::int from password_reset_requests where user_id = 'a2500000-0000-0000-0000-000000000002') = 1,
  'the Administrator sees the request');
select lives_ok($$ select close_password_reset('a2500000-0000-0000-0000-000000000002', true) $$, 'the Administrator closes it after setting a new password');
select is(pg_temp.requests('a2500000-0000-0000-0000-000000000002', 'done'), 1, 'the request is done');
select is(pg_temp.notes(true), 1, 'and its notification moved to Archived');

select * from finish();
rollback;
