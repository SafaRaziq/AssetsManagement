-- =============================================================================
-- Tests for the single-company rule.
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(6);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a6000000-0000-0000-0000-000000000001', 'p6.someone@test.com', '{"full_name":"Someone"}');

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

-- Make sure the company exists (an empty database has none yet).
insert into organizations (name, slug)
select 'Only Company', 'only-company'
where not exists (select 1 from organizations);

select is((select count(*)::int from organizations), 1, 'there is exactly one company');

select pg_temp.act_as('a6000000-0000-0000-0000-000000000001');
select throws_ok($$ select create_organization('Second Company') $$,
  '23505', null, 'a user cannot create a second company');
select is((select count(*)::int from organization_members where user_id = 'a6000000-0000-0000-0000-000000000001'), 0,
  'the failed attempt did not make anyone a member');

select pg_temp.act_as(null);
select set_config('test.name', (select name from organizations), true);
select throws_ok($$ insert into organizations (name, slug) values ('Second', 'second') $$,
  '23505', null, 'even the database owner cannot add a second company');

-- Logged-out visitors (anon) only get the name and "is set up" through the function.
set local role anon;
select is((select is_set_up from get_company_info()), true, 'anon can see that setup is done');
select is((select name from get_company_info()), current_setting('test.name'),
  'anon can see the company name (wrong if anon could not call the function)');

select * from finish();
rollback;
