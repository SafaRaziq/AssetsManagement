-- =============================================================================
-- Tests for asset returns (2026-12-23):
--   request_asset_return(), review_asset_return(), cancel_asset_return(),
--   my_asset_returns(), RLS and notifications.
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- Two organizations to prove isolation (the one-company rule comes back at ROLLBACK).
drop index public.organizations_only_one;

select plan(27);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1800000-0000-0000-0000-000000000001', 'p18.admin.a@test.com',   '{"full_name":"Admin A"}'),
  ('a1800000-0000-0000-0000-000000000002', 'p18.manager.a@test.com', '{"full_name":"ICT Officer A"}'),
  ('a1800000-0000-0000-0000-000000000003', 'p18.staff.a@test.com',   '{"full_name":"Staff A"}'),
  ('a1800000-0000-0000-0000-000000000004', 'p18.staff2.a@test.com',  '{"full_name":"Staff Two"}'),
  ('a1800000-0000-0000-0000-000000000005', 'p18.viewer.a@test.com',  '{"full_name":"Viewer A"}'),
  ('b1800000-0000-0000-0000-000000000001', 'p18.admin.b@test.com',   '{"full_name":"Admin B"}');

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

create function pg_temp.uid(who text) returns uuid language sql as $$
  select case who
    when 'admin'   then 'a1800000-0000-0000-0000-000000000001'::uuid
    when 'manager' then 'a1800000-0000-0000-0000-000000000002'::uuid
    when 'staff'   then 'a1800000-0000-0000-0000-000000000003'::uuid
    when 'staff2'  then 'a1800000-0000-0000-0000-000000000004'::uuid
    when 'viewer'  then 'a1800000-0000-0000-0000-000000000005'::uuid
    when 'admin_b' then 'b1800000-0000-0000-0000-000000000001'::uuid
  end
$$;
grant execute on function pg_temp.uid(text) to authenticated, anon;

-- Read as the database owner (not limited by RLS).
create function pg_temp.inbox(who text, k text) returns int language sql security definer as $$
  select count(*)::int from public.notifications
  where user_id = pg_temp.uid(who) and kind::text = k and archived_at is null
$$;
create function pg_temp.asset(n text) returns public.assets language sql security definer as $$
  select * from public.assets where name = n and organization_id = current_setting('test.org_a')::uuid
$$;
create function pg_temp.ret(n text) returns public.asset_returns language sql security definer as $$
  select r.* from public.asset_returns r join public.assets a on a.id = r.asset_id
  where a.name = n and a.organization_id = current_setting('test.org_a')::uuid
  order by r.created_at desc limit 1
$$;
grant execute on function pg_temp.inbox(text, text) to authenticated, anon;
grant execute on function pg_temp.asset(text) to authenticated, anon;
grant execute on function pg_temp.ret(text) to authenticated, anon;

select pg_temp.act_as(pg_temp.uid('admin'));
select set_config('test.org_a', create_organization('Phase Eighteen A')::text, true);
select pg_temp.act_as(pg_temp.uid('admin_b'));
select set_config('test.org_b', create_organization('Phase Eighteen B')::text, true);
select pg_temp.act_as(null);

insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org_a')::uuid, pg_temp.uid('manager'), 'asset_manager'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('staff'),   'staff'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('staff2'),  'staff'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('viewer'),  'viewer');

insert into locations (organization_id, name) values
  (current_setting('test.org_a')::uuid, 'P18 Store'),
  (current_setting('test.org_a')::uuid, 'P18 Open office');
select set_config('test.store', (select id::text from locations
  where name = 'P18 Store' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.office', (select id::text from locations
  where name = 'P18 Open office' and organization_id = current_setting('test.org_a')::uuid), true);
insert into asset_categories (organization_id, name) values (current_setting('test.org_a')::uuid, 'P18 Laptop');
select set_config('test.cat', (select id::text from asset_categories
  where name = 'P18 Laptop' and organization_id = current_setting('test.org_a')::uuid), true);

insert into employees (organization_id, full_name, user_id, location_id) values
  (current_setting('test.org_a')::uuid, 'Staff A',   pg_temp.uid('staff'),   current_setting('test.office')::uuid),
  (current_setting('test.org_a')::uuid, 'Staff Two', pg_temp.uid('staff2'),  null),
  (current_setting('test.org_a')::uuid, 'ICT A',     pg_temp.uid('manager'), null);
select set_config('test.emp', (select id::text from employees
  where full_name = 'Staff A' and organization_id = current_setting('test.org_a')::uuid), true);

-- Staff A holds three laptops (handed over by the ICT Officer); one stays in the store.
insert into assets (organization_id, name, category_id, location_id) values
  (current_setting('test.org_a')::uuid, 'Laptop repair',  current_setting('test.cat')::uuid, current_setting('test.store')::uuid),
  (current_setting('test.org_a')::uuid, 'Laptop upgrade', current_setting('test.cat')::uuid, current_setting('test.store')::uuid),
  (current_setting('test.org_a')::uuid, 'Laptop keep',    current_setting('test.cat')::uuid, current_setting('test.store')::uuid),
  (current_setting('test.org_a')::uuid, 'Laptop store',   current_setting('test.cat')::uuid, current_setting('test.store')::uuid);
select pg_temp.act_as(pg_temp.uid('manager'));
select relocate_asset((pg_temp.asset(n)).id, current_setting('test.emp')::uuid, current_setting('test.office')::uuid)
from unnest(array['Laptop repair', 'Laptop upgrade', 'Laptop keep']) n;

-- ---------------------------------------------------------------------------
-- 1. Asking to return
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('staff2'));
select throws_like($$ select request_asset_return((pg_temp.asset('Laptop repair')).id, 'repair', null) $$,
  '%only return an asset that is assigned to you%', 'someone who does not hold the asset cannot return it');

select pg_temp.act_as(pg_temp.uid('staff'));
select throws_like($$ select request_asset_return((pg_temp.asset('Laptop store')).id, 'not_needed', null) $$,
  '%only return an asset that is assigned to you%', 'an asset in the store cannot be returned');
select throws_like($$ select request_asset_return((pg_temp.asset('Laptop upgrade')).id, 'other', '  ') $$,
  '%few words%', '"Other" needs a few words');
select lives_ok($$ select request_asset_return((pg_temp.asset('Laptop repair')).id, 'repair', 'Screen flickers') $$,
  'the holder can ask to return an asset for repair');
select throws_like($$ select request_asset_return((pg_temp.asset('Laptop repair')).id, 'repair', null) $$,
  '%already asked%', 'only one waiting return per asset');
select lives_ok($$ select request_asset_return((pg_temp.asset('Laptop upgrade')).id, 'upgrade', null) $$,
  'the holder can ask to return an asset for an upgrade');
select lives_ok($$ select request_asset_return((pg_temp.asset('Laptop keep')).id, 'not_needed', null) $$,
  'the holder can ask to return an asset they no longer need');
select is((select count(*)::int from my_asset_returns()), 3, 'my_asset_returns() lists my 3 returns');
select throws_like($$ insert into asset_returns (organization_id, asset_id, employee_id, reason)
  values (current_setting('test.org_a')::uuid, (pg_temp.asset('Laptop store')).id, current_setting('test.emp')::uuid, 'other') $$,
  '%permission denied%', 'nobody writes asset_returns directly');

-- ---------------------------------------------------------------------------
-- 2. Who sees them, notifications
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('staff2'));
select is((select count(*)::int from asset_returns), 0, 'other Staff do not see my returns');
select pg_temp.act_as(pg_temp.uid('viewer'));
select is((select count(*)::int from asset_returns), 3, 'Management / Viewer sees all returns');
select pg_temp.act_as(pg_temp.uid('admin_b'));
select is((select count(*)::int from asset_returns), 0, 'another company never sees them');
select is(pg_temp.inbox('manager', 'asset_return'), 3, 'the ICT Officer is told about each return');
select is(pg_temp.inbox('admin', 'asset_return'), 3, 'the Administrator is told too');

-- ---------------------------------------------------------------------------
-- 3. Receiving and rejecting
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('staff'));
select throws_like($$ select review_asset_return((pg_temp.ret('Laptop repair')).id, true, current_setting('test.store')::uuid) $$,
  '%not allowed%', 'Staff cannot confirm a return');
select pg_temp.act_as(pg_temp.uid('manager'));
select throws_like($$ select review_asset_return((pg_temp.ret('Laptop repair')).id, true, null) $$,
  '%Choose where%', 'receiving needs the room where the asset is kept');
select lives_ok($$ select review_asset_return((pg_temp.ret('Laptop repair')).id, true, current_setting('test.store')::uuid) $$,
  'the ICT Officer confirms the repair return');
select is((pg_temp.asset('Laptop repair')).assigned_employee_id, null, 'the asset no longer has a holder');
select is((pg_temp.asset('Laptop repair')).status::text, 'damaged', 'returned for repair -> Damaged');
select is((pg_temp.asset('Laptop repair')).location_id, current_setting('test.store')::uuid, 'and it is in the store');
select is((select count(*)::int from asset_movements where asset_id = (pg_temp.asset('Laptop repair')).id
  and reason like 'Returned: needs repair%'), 1, 'the return is in the asset''s history');

select lives_ok($$ select review_asset_return((pg_temp.ret('Laptop upgrade')).id, true, current_setting('test.store')::uuid) $$,
  'the ICT Officer confirms the upgrade return');
select is((pg_temp.asset('Laptop upgrade')).status::text, 'available', 'returned for upgrade -> Available');
select throws_like($$ select review_asset_return((pg_temp.ret('Laptop keep')).id, false, null, '  ') $$,
  '%why the return is rejected%', 'rejecting needs a reason');
select lives_ok($$ select review_asset_return((pg_temp.ret('Laptop keep')).id, false, null, 'Keep it until your replacement arrives') $$,
  'a return can be rejected with a reason');
select is((pg_temp.asset('Laptop keep')).assigned_employee_id, current_setting('test.emp')::uuid,
  'a rejected return leaves the asset with the person');
select is(pg_temp.inbox('staff', 'asset_return_decided'), 3, 'the person is told about each decision');

select * from finish();
rollback;
