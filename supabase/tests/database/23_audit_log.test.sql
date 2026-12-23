-- =============================================================================
-- Tests for the audit log (Phase 10): audit_row_change() trigger, who may read
-- the log (Administrators + Auditors only) and that nobody can change it.
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- Two organizations to prove isolation (the one-company rule comes back at ROLLBACK).
drop index public.organizations_only_one;

select plan(23);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a2300000-0000-0000-0000-000000000001', 'p23.admin.a@test.com',   '{"full_name":"Admin A"}'),
  ('a2300000-0000-0000-0000-000000000002', 'p23.manager.a@test.com', '{"full_name":"ICT Officer A"}'),
  ('a2300000-0000-0000-0000-000000000003', 'p23.staff.a@test.com',   '{"full_name":"Staff A"}'),
  ('a2300000-0000-0000-0000-000000000004', 'p23.viewer.a@test.com',  '{"full_name":"Viewer A"}'),
  ('a2300000-0000-0000-0000-000000000005', 'p23.auditor.a@test.com', '{"full_name":"Auditor A"}'),
  ('b2300000-0000-0000-0000-000000000001', 'p23.admin.b@test.com',   '{"full_name":"Admin B"}');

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
    when 'admin'   then 'a2300000-0000-0000-0000-000000000001'::uuid
    when 'manager' then 'a2300000-0000-0000-0000-000000000002'::uuid
    when 'staff'   then 'a2300000-0000-0000-0000-000000000003'::uuid
    when 'viewer'  then 'a2300000-0000-0000-0000-000000000004'::uuid
    when 'auditor' then 'a2300000-0000-0000-0000-000000000005'::uuid
    when 'admin_b' then 'b2300000-0000-0000-0000-000000000001'::uuid
  end
$$;
grant execute on function pg_temp.uid(text) to authenticated, anon;

-- Read the log as the database owner (not limited by RLS).
create function pg_temp.last_log(t text) returns public.audit_log language sql security definer as $$
  select * from public.audit_log
  where table_name = t and organization_id = current_setting('test.org_a')::uuid
  order by id desc limit 1
$$;
create function pg_temp.log_count(t text) returns int language sql security definer as $$
  select count(*)::int from public.audit_log
  where table_name = t and organization_id = current_setting('test.org_a')::uuid
$$;
create function pg_temp.asset(n text) returns public.assets language sql security definer as $$
  select * from public.assets where name = n and organization_id = current_setting('test.org_a')::uuid
$$;
grant execute on function pg_temp.last_log(text) to authenticated, anon;
grant execute on function pg_temp.log_count(text) to authenticated, anon;
grant execute on function pg_temp.asset(text) to authenticated, anon;

select pg_temp.act_as(pg_temp.uid('admin'));
select set_config('test.org_a', create_organization('Phase TwentyThree A')::text, true);
select pg_temp.act_as(pg_temp.uid('admin_b'));
select set_config('test.org_b', create_organization('Phase TwentyThree B')::text, true);
select pg_temp.act_as(null);

insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org_a')::uuid, pg_temp.uid('manager'), 'asset_manager'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('staff'),   'staff'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('viewer'),  'viewer'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('auditor'), 'auditor');

insert into locations (organization_id, name) values (current_setting('test.org_a')::uuid, 'P23 Store');
select set_config('test.store', (select id::text from locations
  where name = 'P23 Store' and organization_id = current_setting('test.org_a')::uuid), true);
insert into asset_categories (organization_id, name) values (current_setting('test.org_a')::uuid, 'P23 Laptop');
select set_config('test.cat', (select id::text from asset_categories
  where name = 'P23 Laptop' and organization_id = current_setting('test.org_a')::uuid), true);
insert into employees (organization_id, full_name, staff_no) values
  (current_setting('test.org_a')::uuid, 'P23 Holder', 'P23-001');
select set_config('test.emp', (select id::text from employees
  where full_name = 'P23 Holder' and organization_id = current_setting('test.org_a')::uuid), true);

-- ---------------------------------------------------------------------------
-- 1. Changes are written by the trigger
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('manager'));
insert into assets (organization_id, name, category_id, location_id, purchase_cost) values
  (current_setting('test.org_a')::uuid, 'P23 ThinkPad', current_setting('test.cat')::uuid, current_setting('test.store')::uuid, 4200);
select pg_temp.act_as(null);

select is((pg_temp.last_log('assets')).action, 'insert', 'creating an asset writes an "insert" line');
select is((pg_temp.last_log('assets')).actor_name, 'ICT Officer A', 'the line keeps the name of who did it');
select is((pg_temp.last_log('assets')).actor_role, 'asset_manager', '... and their role at that moment');
select ok((pg_temp.last_log('assets')).record_label like '% · P23 ThinkPad', 'the line has a readable label (tag · name)');
select is((pg_temp.last_log('assets')).asset_id, (pg_temp.asset('P23 ThinkPad')).id, 'the line is linked to the asset');
select ok(not ((pg_temp.last_log('assets')).new_values ? 'created_at')
          and not ((pg_temp.last_log('assets')).new_values ? 'id'),
  'technical fields (id, created_at) are not saved');

select pg_temp.act_as(pg_temp.uid('manager'));
update assets set name = 'P23 ThinkPad T14', purchase_cost = 4200 where id = (pg_temp.asset('P23 ThinkPad')).id;
select pg_temp.act_as(null);
select is((pg_temp.last_log('assets')).old_values, '{"name": "P23 ThinkPad"}'::jsonb,
  'an update saves only the changed field, old value ...');
select is((pg_temp.last_log('assets')).new_values, '{"name": "P23 ThinkPad T14"}'::jsonb, '... and new value');

select pg_temp.act_as(pg_temp.uid('manager'));
update assets set notes = notes where id = (pg_temp.asset('P23 ThinkPad T14')).id;
select pg_temp.act_as(null);
select is(pg_temp.log_count('assets'), 2, 'an update that changes nothing writes no line');

select pg_temp.act_as(pg_temp.uid('manager'));
select relocate_asset((pg_temp.asset('P23 ThinkPad T14')).id, current_setting('test.emp')::uuid, current_setting('test.store')::uuid);
select pg_temp.act_as(null);
select is((pg_temp.last_log('assets')).new_values ->> 'assigned_employee_id', current_setting('test.emp'),
  'handing an asset to someone (relocate_asset) is logged too');

select pg_temp.act_as(pg_temp.uid('manager'));
insert into maintenance_records (organization_id, asset_id, type, status, title) values
  (current_setting('test.org_a')::uuid, (pg_temp.asset('P23 ThinkPad T14')).id, 'repair', 'scheduled', 'P23 battery');
select pg_temp.act_as(null);
select is((pg_temp.last_log('maintenance_records')).asset_id, (pg_temp.asset('P23 ThinkPad T14')).id,
  'a maintenance job is linked to its asset (for the asset''s change history)');

select pg_temp.act_as(pg_temp.uid('admin'));
insert into invitations (organization_id, email, role, invited_by) values
  (current_setting('test.org_a')::uuid, 'p23.new@test.com', 'staff', pg_temp.uid('admin'));
update organization_members set role = 'viewer'
  where organization_id = current_setting('test.org_a')::uuid and user_id = pg_temp.uid('staff');
select pg_temp.act_as(null);
select ok(not ((pg_temp.last_log('invitations')).new_values ? 'token'), 'the secret invitation token is never saved');
select is((pg_temp.last_log('organization_members')).new_values, '{"role": "viewer"}'::jsonb,
  'a role change is logged ...');
select is((pg_temp.last_log('organization_members')).record_label, 'Staff A', '... with the person''s name');

-- A change made by the system (no logged-in user) is kept with an empty name ("System").
update assets set notes = 'P23 checked' where id = (pg_temp.asset('P23 ThinkPad T14')).id;
select is((pg_temp.last_log('assets')).actor_name, null, 'a change without a user is logged as the system');

-- ---------------------------------------------------------------------------
-- 2. Who can read it
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('admin'));
select ok((select count(*) from audit_log) > 0, 'an Administrator can read the log');
select pg_temp.act_as(pg_temp.uid('auditor'));
select ok((select count(*) from audit_log) > 0, 'an Auditor can read the log');
select pg_temp.act_as(pg_temp.uid('manager'));
select is((select count(*) from audit_log)::int, 0, 'an ICT Officer cannot read the log');
select pg_temp.act_as(pg_temp.uid('viewer'));
select is((select count(*) from audit_log)::int, 0, 'Staff, Viewers (and others) cannot read the log');
select pg_temp.act_as(pg_temp.uid('admin_b'));
select is((select count(*) from audit_log where organization_id = current_setting('test.org_a')::uuid)::int, 0,
  'another company''s Administrator cannot read this log');

-- ---------------------------------------------------------------------------
-- 3. Nobody can change it
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('admin'));
select throws_ok($$ delete from audit_log $$, '42501', null, 'an Administrator cannot delete log lines');
select pg_temp.act_as(null);
select throws_like($$ update audit_log set actor_name = 'Someone else'
    where organization_id = current_setting('test.org_a')::uuid $$,
  '%cannot be changed%', 'even the database owner cannot edit the log');

-- Deleting a whole company is still possible: its log goes with it.
select lives_ok($$ delete from organizations where id = current_setting('test.org_b')::uuid $$,
  'deleting a company also removes its log (the only allowed delete)');

select * from finish();
rollback;
