-- =============================================================================
-- Tests for department holders: an asset can be held by a person OR a whole
-- department (shared printer, Wi-Fi, TV...).  Run with: npm run db:test:remote
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
drop index public.organizations_only_one;

select plan(20);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a2400000-0000-0000-0000-000000000001', 'p24.admin@test.com',  '{"full_name":"Admin"}'),
  ('a2400000-0000-0000-0000-000000000002', 'p24.ict@test.com',    '{"full_name":"ICT"}'),
  ('a2400000-0000-0000-0000-000000000003', 'p24.staff@test.com',  '{"full_name":"Staff"}'),
  ('a2400000-0000-0000-0000-000000000004', 'p24.other@test.com',  '{"full_name":"Other admin"}');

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

-- Read an asset as the database owner (not limited by RLS).
create function pg_temp.asset(asset_id text) returns public.assets language sql security definer as $$
  select * from public.assets where id = asset_id::uuid
$$;
grant execute on function pg_temp.asset(text) to authenticated, anon;

-- ---- Two companies: A (the one we test) and B (for the "other company" check)
select pg_temp.act_as('a2400000-0000-0000-0000-000000000001');
select set_config('test.org', create_organization('Dept Holder Test')::text, true);
select pg_temp.act_as('a2400000-0000-0000-0000-000000000004');
select set_config('test.org_b', create_organization('Dept Holder Other')::text, true);
select pg_temp.act_as(null);
insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org')::uuid, 'a2400000-0000-0000-0000-000000000002', 'asset_manager'),
  (current_setting('test.org')::uuid, 'a2400000-0000-0000-0000-000000000003', 'staff');
insert into departments (organization_id, name) values
  (current_setting('test.org')::uuid, 'Admin dept'),
  (current_setting('test.org')::uuid, 'Finance dept'),
  (current_setting('test.org_b')::uuid, 'Other company dept');
insert into departments (organization_id, name, is_active) values (current_setting('test.org')::uuid, 'Closed dept', false);
insert into asset_categories (organization_id, name) values (current_setting('test.org')::uuid, 'Printer');
insert into employees (organization_id, full_name, user_id) values
  (current_setting('test.org')::uuid, 'Holder person', 'a2400000-0000-0000-0000-000000000003');
insert into assets (organization_id, name, category_id)
  select current_setting('test.org')::uuid, n,
         (select id from asset_categories where organization_id = current_setting('test.org')::uuid)
  from unnest(array['Office printer', 'Spare printer']) n;

select set_config('test.printer', (select id::text from assets where name = 'Office printer' and organization_id = current_setting('test.org')::uuid), true);
select set_config('test.spare',   (select id::text from assets where name = 'Spare printer'  and organization_id = current_setting('test.org')::uuid), true);
select set_config('test.admin_dept',   (select id::text from departments where name = 'Admin dept'   and organization_id = current_setting('test.org')::uuid), true);
select set_config('test.finance_dept', (select id::text from departments where name = 'Finance dept' and organization_id = current_setting('test.org')::uuid), true);
select set_config('test.closed_dept',  (select id::text from departments where name = 'Closed dept'  and organization_id = current_setting('test.org')::uuid), true);
select set_config('test.other_dept',   (select id::text from departments where name = 'Other company dept'), true);
select set_config('test.person', (select id::text from employees where organization_id = current_setting('test.org')::uuid), true);

-- ---- Give the printer to a department (as the ICT Officer)
select pg_temp.act_as('a2400000-0000-0000-0000-000000000002');
select lives_ok($$ select relocate_asset(current_setting('test.printer')::uuid, null, null, current_date,
                     'Shared printer', current_setting('test.admin_dept')::uuid) $$,
  'the ICT Officer can give an asset to a department');
select is((pg_temp.asset(current_setting('test.printer'))).status::text, 'in_use', 'held by a department = In use');
select is((pg_temp.asset(current_setting('test.printer'))).assigned_department_id::text, current_setting('test.admin_dept'),
  'the department is the holder');
select is((pg_temp.asset(current_setting('test.printer'))).department_id::text, current_setting('test.admin_dept'),
  'the holding department is also the department it is charged to');
select is((select count(*)::int from asset_movements where asset_id = current_setting('test.printer')::uuid
           and to_department_id = current_setting('test.admin_dept')::uuid), 1, 'the hand-over is in the movement history');

-- ---- Move it to another department, then to a person
select lives_ok($$ select relocate_asset(current_setting('test.printer')::uuid, null, null, current_date, null,
                     current_setting('test.finance_dept')::uuid) $$, 'move from one department to another');
-- (one transaction = same created_at for every row, so look the move up by where it went)
select is((select from_department_id::text from asset_movements where asset_id = current_setting('test.printer')::uuid
           and to_department_id = current_setting('test.finance_dept')::uuid), current_setting('test.admin_dept'),
  '... the history shows where it came from');
select lives_ok($$ select relocate_asset(current_setting('test.printer')::uuid, current_setting('test.person')::uuid, null) $$,
  'old 3-argument call still works: give it to a person');
select ok((pg_temp.asset(current_setting('test.printer'))).assigned_department_id is null
          and (pg_temp.asset(current_setting('test.printer'))).assigned_employee_id is not null,
  'a person now holds it, no department');

-- ---- Back to the store = Available
select lives_ok($$ select relocate_asset(current_setting('test.printer')::uuid, null, null) $$, 'back to the store');
select is((pg_temp.asset(current_setting('test.printer'))).status::text, 'available', 'nobody holds it = Available');

-- ---- Wrong choices are refused
select throws_ok($$ select relocate_asset(current_setting('test.spare')::uuid, current_setting('test.person')::uuid, null,
                      current_date, null, current_setting('test.admin_dept')::uuid) $$,
  'P0001', 'Choose a person OR a department, not both', 'a person AND a department is refused');
select throws_ok($$ select relocate_asset(current_setting('test.spare')::uuid, null, null, current_date, null,
                      current_setting('test.closed_dept')::uuid) $$,
  'P0001', 'Choose an active department of this organization', 'an inactive department is refused');
select throws_ok($$ select relocate_asset(current_setting('test.spare')::uuid, null, null, current_date, null,
                      current_setting('test.other_dept')::uuid) $$,
  'P0001', 'Choose an active department of this organization', 'a department of another company is refused');

-- ---- The table rules (as the database owner, so no function is in between)
select pg_temp.act_as(null);
select throws_ok($$ update assets set assigned_department_id = current_setting('test.admin_dept')::uuid,
                      assigned_employee_id = current_setting('test.person')::uuid, status = 'in_use'
                    where id = current_setting('test.spare')::uuid $$,
  '23514', null, 'a person and a department at the same time is impossible');
select throws_ok($$ update assets set assigned_department_id = current_setting('test.admin_dept')::uuid
                    where id = current_setting('test.spare')::uuid $$,
  '23514', null, 'held by a department but still "Available" is impossible');

-- ---- Nobody can change the holder directly (only through relocate_asset)
select pg_temp.act_as('a2400000-0000-0000-0000-000000000002');
select throws_ok($$ update assets set assigned_department_id = current_setting('test.admin_dept')::uuid
                    where id = current_setting('test.spare')::uuid $$,
  '42501', null, 'the holder column cannot be updated directly');

-- ---- Staff cannot hand assets to departments, nor request a department's asset
select pg_temp.act_as('a2400000-0000-0000-0000-000000000003');
select throws_ok($$ select relocate_asset(current_setting('test.spare')::uuid, null, null, current_date, null,
                      current_setting('test.admin_dept')::uuid) $$,
  '42501', null, 'Staff cannot relocate');

-- ---- After a repair a department's asset goes back to In use
select pg_temp.act_as('a2400000-0000-0000-0000-000000000002');
select relocate_asset(current_setting('test.spare')::uuid, null, null, current_date, null, current_setting('test.admin_dept')::uuid);
insert into maintenance_records (organization_id, asset_id, title, status, started_on)
  values (current_setting('test.org')::uuid, current_setting('test.spare')::uuid, 'Fix rollers', 'in_progress', current_date);
select is((pg_temp.asset(current_setting('test.spare'))).status::text, 'under_maintenance', 'in repair');
update maintenance_records set status = 'completed', completed_on = current_date where title = 'Fix rollers';
select is((pg_temp.asset(current_setting('test.spare'))).status::text, 'in_use', 'repair done: back In use for the department');

select * from finish();
rollback;
