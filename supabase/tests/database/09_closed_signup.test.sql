-- =============================================================================
-- Tests: self sign-up is CLOSED (only Administrators add people) + brand colour.
-- (Self sign-up with approval existed 2026-12-09 → 2026-12-11 and was removed.)
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(9);

-- Test users (the sign-up trigger creates their profiles).
insert into auth.users (id, email, raw_user_meta_data) values
  ('a9000000-0000-0000-0000-000000000001', 'p9.admin@test.com',    '{"full_name":"P9 Admin"}'),
  ('a9000000-0000-0000-0000-000000000003', 'p9.stranger@test.com', '{"full_name":"P9 Stranger"}');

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
  (current_setting('test.org')::uuid, 'a9000000-0000-0000-0000-000000000001', 'admin');

-- ---------- Self sign-up is gone ----------
select hasnt_table('public', 'access_requests', 'the access_requests table is removed');
select hasnt_function('public', 'request_access', 'request_access() is removed');
select hasnt_function('public', 'decide_access_request', 'decide_access_request() is removed');

-- Someone who made an account anyway (e.g. straight through the Supabase API):
select pg_temp.act_as('a9000000-0000-0000-0000-000000000003');
select is((select count(*)::int from organization_members where user_id = 'a9000000-0000-0000-0000-000000000003'), 0,
  'an account made without an Administrator has no membership');
select is((select count(*)::int from assets), 0, '... and sees no assets');
select is((select count(*)::int from employees), 0, '... and sees no employees');
select throws_ok(
  format('insert into organization_members (organization_id, user_id, role) values (%L, %L, %L)',
    current_setting('test.org'), 'a9000000-0000-0000-0000-000000000003', 'admin'),
  '42501', null, '... and cannot add itself as a member');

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
