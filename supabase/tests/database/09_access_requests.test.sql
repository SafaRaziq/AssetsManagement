-- =============================================================================
-- Tests for self sign-up with approval (access_requests), its notifications
-- and the brand colour. (Removed 2026-12-11, restored 2026-12-14.)
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(26);

-- Test users (the sign-up trigger creates their profiles).
insert into auth.users (id, email, raw_user_meta_data) values
  ('a9000000-0000-0000-0000-000000000001', 'p9.admin@test.com',    '{"full_name":"P9 Admin"}'),
  ('a9000000-0000-0000-0000-000000000002', 'p9.staff@test.com',    '{"full_name":"P9 Staff"}'),
  ('a9000000-0000-0000-0000-000000000003', 'p9.newcomer@test.com', '{"full_name":"P9 Newcomer"}'),
  ('a9000000-0000-0000-0000-000000000004', 'p9.stranger@test.com', '{"full_name":"P9 Stranger"}');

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

-- The one company (an empty database has none yet).
insert into organizations (name, slug)
select 'Only Company', 'only-company'
where not exists (select 1 from organizations);
select set_config('test.org', (select id::text from organizations), true);

insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org')::uuid, 'a9000000-0000-0000-0000-000000000001', 'admin'),
  (current_setting('test.org')::uuid, 'a9000000-0000-0000-0000-000000000002', 'staff');

-- ---------- Asking for access ----------
set local role anon;
select throws_ok($$ select request_access() $$, '42501', null, 'logged-out visitors cannot request access');

select pg_temp.act_as('a9000000-0000-0000-0000-000000000003');
select is(request_access(), 'pending'::access_request_status, 'a new account can request access');
select is((select email from access_requests where user_id = 'a9000000-0000-0000-0000-000000000003'),
  'p9.newcomer@test.com', 'the request carries the e-mail address');
select is(request_access(), 'pending'::access_request_status, 'asking twice keeps one pending request');
select is((select count(*)::int from organization_members where user_id = 'a9000000-0000-0000-0000-000000000003'), 0,
  'a pending request gives NO membership');
select is((select count(*)::int from assets), 0, 'a pending user sees no assets');

select pg_temp.act_as('a9000000-0000-0000-0000-000000000004');
select lives_ok($$ select request_access() $$, 'a second newcomer can request access');
select is((select count(*)::int from access_requests), 1, 'a requester only sees their own request');
select throws_ok(
  format('select decide_access_request(%L, true, %L)',
    (select id from access_requests where user_id = 'a9000000-0000-0000-0000-000000000004'), 'admin'),
  'P0001', 'Access request not found', 'a requester cannot approve their own request');
select throws_ok($$ update access_requests set status = 'approved' $$, '42501', null,
  'a requester cannot change requests directly');

select pg_temp.act_as('a9000000-0000-0000-0000-000000000002');
select throws_ok($$ select request_access() $$, 'P0001', null, 'a member cannot use request_access()');
select is((select count(*)::int from access_requests), 0, 'Staff cannot see access requests');
select is((select count(*)::int from notifications), 0, 'Staff get no sign-up notifications');

-- ---------- Deciding ----------
select pg_temp.act_as('a9000000-0000-0000-0000-000000000001');
select set_config('test.req3', (select id::text from access_requests where user_id = 'a9000000-0000-0000-0000-000000000003'), true);
select set_config('test.req4', (select id::text from access_requests where user_id = 'a9000000-0000-0000-0000-000000000004'), true);
select is((select count(*)::int from access_requests where user_id in
  ('a9000000-0000-0000-0000-000000000003', 'a9000000-0000-0000-0000-000000000004')), 2,
  'an Administrator sees the requests');
-- The sign-up told the Administrator (bell in the top bar).
select is((select count(*)::int from notifications
           where kind = 'access_request' and source_id = current_setting('test.req3')::uuid and archived_at is null), 1,
  'a new sign-up sends the Administrator a notification');
select is((select link from notifications where source_id = current_setting('test.req3')::uuid), '/settings/members',
  '... that opens Users & members');
select throws_ok(format('select decide_access_request(%L, true, %L)', current_setting('test.req3'), 'owner'),
  'P0001', 'Only an Owner can give the owner role', 'an Administrator cannot approve someone as Owner');

select lives_ok(format('select decide_access_request(%L, true, %L)', current_setting('test.req3'), 'viewer'),
  'an Administrator can approve a request');
select is((select role::text from organization_members where user_id = 'a9000000-0000-0000-0000-000000000003'),
  'viewer', 'approving creates the membership with the chosen role');
select isnt((select archived_at from notifications where source_id = current_setting('test.req3')::uuid), null,
  'once approved, the notification moves to Archived by itself');
select throws_ok(format('select decide_access_request(%L, true, %L)', current_setting('test.req3'), 'viewer'),
  'P0001', 'This request was already approved', 'a request cannot be decided twice');

select lives_ok(format('select decide_access_request(%L, false)', current_setting('test.req4')),
  'an Administrator can reject a request');
select pg_temp.act_as('a9000000-0000-0000-0000-000000000004');
select is(request_access(), 'rejected'::access_request_status, 'a rejected user cannot simply ask again');
select is((select count(*)::int from organization_members where user_id = 'a9000000-0000-0000-0000-000000000004'), 0,
  'a rejected user has no membership');

-- ---------- Brand colour ----------
select pg_temp.act_as('a9000000-0000-0000-0000-000000000001');
select throws_ok($$ update organizations set brand_color = 'red' $$, '23514', null,
  'the brand colour must be #rrggbb');
update organizations set brand_color = '#14b8a6';
set local role anon;
select is((select brand_color from get_company_info()), '#14b8a6',
  'an Administrator can change the colour and logged-out pages can read it');

select * from finish();
rollback;
