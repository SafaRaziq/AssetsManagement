-- =============================================================================
-- Tests for self sign-up WITHOUT approval (2026-12-18): join_company().
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1400000-0000-0000-0000-000000000001', 'p14.newbie@test.com',   '{"full_name":"New Person"}'),
  ('a1400000-0000-0000-0000-000000000002', 'p14.declined@test.com', '{"full_name":"Declined Person"}');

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

-- The real company of this database (the one-company rule): read as the owner.
select set_config('test.org', (select id::text from organizations limit 1), true);
create function pg_temp.member(uid uuid) returns public.organization_members language sql security definer as $$
  select * from public.organization_members where user_id = uid and organization_id = current_setting('test.org')::uuid
$$;
create function pg_temp.joined_notes() returns int language sql security definer as $$
  select count(*)::int from public.notifications
  where kind = 'access_request' and title = 'New user joined' and source_id = 'a1400000-0000-0000-0000-000000000001'
$$;
grant execute on function pg_temp.member(uuid) to authenticated;
grant execute on function pg_temp.joined_notes() to authenticated;

-- Declined earlier (an old rejected request).
insert into access_requests (organization_id, user_id, full_name, email, status)
values (current_setting('test.org')::uuid, 'a1400000-0000-0000-0000-000000000002', 'Declined Person', 'p14.declined@test.com', 'rejected');

select pg_temp.act_as(null);
set local role anon;
select throws_ok($$ select join_company() $$, '42501', null, 'logged-out visitors cannot join');
reset role;

select pg_temp.act_as('a1400000-0000-0000-0000-000000000001');
select is((select count(*)::int from organizations), 0, 'before joining, the new account sees no company');
select is(join_company(), current_setting('test.org')::uuid, 'a new account joins the company straight away');
select is((pg_temp.member('a1400000-0000-0000-0000-000000000001')).role::text, 'staff', 'as Staff');
select is((pg_temp.member('a1400000-0000-0000-0000-000000000001')).status::text, 'active', 'and active (no approval needed)');
select is((select count(*)::int from organizations), 1, 'after joining, they see the company');
select throws_ok($$ select join_company() $$, 'P0001',
  'You already have an account in this company. Ask an administrator.', 'joining twice is refused');
select ok(pg_temp.joined_notes() >= 1, 'the Administrators are told that someone joined');

select pg_temp.act_as('a1400000-0000-0000-0000-000000000002');
select throws_ok($$ select join_company() $$, 'P0001',
  'An administrator declined access for this account. Contact them if this is a mistake.',
  'someone declined earlier stays out');

select * from finish();
rollback;
