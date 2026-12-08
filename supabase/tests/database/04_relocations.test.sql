-- =============================================================================
-- Tests for sections, brands & models, employees and relocate_asset().
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- These tests use TWO organizations to prove that one can never see the other's
-- data (the RLS rules still protect every table). The one-company rule is lifted
-- only inside this transaction; it comes back at the ROLLBACK below.
-- The one-company rule itself is tested in 06_single_company.test.sql.
drop index public.organizations_only_one;

select plan(34);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a4000000-0000-0000-0000-000000000001', 'p4.owner.a@test.com',   '{"full_name":"Owner A"}'),
  ('a4000000-0000-0000-0000-000000000003', 'p4.manager.a@test.com', '{"full_name":"Manager A"}'),
  ('a4000000-0000-0000-0000-000000000004', 'p4.staff.a@test.com',   '{"full_name":"Staff A"}'),
  ('b4000000-0000-0000-0000-000000000001', 'p4.owner.b@test.com',   '{"full_name":"Owner B"}');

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

select pg_temp.act_as('a4000000-0000-0000-0000-000000000001');
select set_config('test.org_a', create_organization('Phase Four A')::text, true);
select pg_temp.act_as('b4000000-0000-0000-0000-000000000001');
select set_config('test.org_b', create_organization('Phase Four B')::text, true);
select pg_temp.act_as(null);

insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org_a')::uuid, 'a4000000-0000-0000-0000-000000000003', 'asset_manager'),
  (current_setting('test.org_a')::uuid, 'a4000000-0000-0000-0000-000000000004', 'staff');
insert into asset_categories (organization_id, name) values (current_setting('test.org_a')::uuid, 'Laptop');
insert into locations (organization_id, name) values
  (current_setting('test.org_a')::uuid, 'HQ'), (current_setting('test.org_a')::uuid, 'Klang');
insert into brands (organization_id, name) values (current_setting('test.org_b')::uuid, 'B Brand');
select set_config('test.cat', (select id::text from asset_categories where name = 'Laptop' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.hq', (select id::text from locations where name = 'HQ' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.klang', (select id::text from locations where name = 'Klang' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.brand_b', (select id::text from brands where name = 'B Brand' and organization_id = current_setting('test.org_b')::uuid), true);

-- ---------------------------------------------------------------------------
-- Sections
-- ---------------------------------------------------------------------------
select is((select section::text from asset_categories where name = 'Laptop' and organization_id = current_setting('test.org_a')::uuid), 'it', 'categories are in the IT section by default');

select pg_temp.act_as('a4000000-0000-0000-0000-000000000003');  -- manager A
select lives_ok($$
  insert into asset_categories (organization_id, name, section) values (current_setting('test.org_a')::uuid, 'Car', 'vehicle')
$$, 'a manager can put a category in another section');

-- ---------------------------------------------------------------------------
-- Brands and models
-- ---------------------------------------------------------------------------
select lives_ok($$ insert into brands (organization_id, name) values (current_setting('test.org_a')::uuid, 'Dell'), (current_setting('test.org_a')::uuid, 'HP') $$,
  'a manager can create brands');
select set_config('test.dell', (select id::text from brands where name = 'Dell' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.hp', (select id::text from brands where name = 'HP' and organization_id = current_setting('test.org_a')::uuid), true);
select lives_ok($$
  insert into models (organization_id, brand_id, name) values
    (current_setting('test.org_a')::uuid, current_setting('test.dell')::uuid, 'Latitude 3430'),
    (current_setting('test.org_a')::uuid, current_setting('test.hp')::uuid, 'ProBook 440 G8')
$$, 'a manager can create models under a brand');
select set_config('test.latitude', (select id::text from models where name = 'Latitude 3430' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.probook', (select id::text from models where name = 'ProBook 440 G8' and organization_id = current_setting('test.org_a')::uuid), true);

select throws_ok($$ insert into brands (organization_id, name) values (current_setting('test.org_a')::uuid, 'DELL') $$,
  '23505', null, 'brand names are unique (case-insensitive)');

select lives_ok($$
  insert into assets (organization_id, name, category_id, brand_id, model_id, old_tag)
  values (current_setting('test.org_a')::uuid, 'Laptop 1', current_setting('test.cat')::uuid,
          current_setting('test.dell')::uuid, current_setting('test.latitude')::uuid, 'ISB/FA/CP/2026/004-28')
$$, 'an asset can have a brand, model and old tag');
select set_config('test.asset', (select id::text from assets where name = 'Laptop 1'), true);
select lives_ok($$
  insert into assets (organization_id, name, category_id, old_tag)
  values (current_setting('test.org_a')::uuid, 'Laptop 2', current_setting('test.cat')::uuid, 'ISB/FA/CP/2026/004-28')
$$, 'old tags may repeat (they come from old spreadsheets)');
select throws_ok($$
  update assets set model_id = current_setting('test.probook')::uuid where id = current_setting('test.asset')::uuid
$$, '23503', null, 'the model must belong to the asset''s brand');
select throws_ok($$
  update assets set brand_id = null where id = current_setting('test.asset')::uuid
$$, '23514', null, 'a model needs a brand');
select throws_ok($$
  update assets set brand_id = current_setting('test.brand_b')::uuid, model_id = null where id = current_setting('test.asset')::uuid
$$, '23503', null, 'an asset cannot use another organization''s brand');

-- ---------------------------------------------------------------------------
-- Employees
-- ---------------------------------------------------------------------------
select lives_ok($$
  insert into employees (organization_id, full_name, staff_no, job_title, location_id) values
    (current_setting('test.org_a')::uuid, 'Ahmad Izzat', 'E001', 'Business Development', current_setting('test.hq')::uuid),
    (current_setting('test.org_a')::uuid, 'Nur Aisyah', 'E002', 'Quantity Surveyor', current_setting('test.hq')::uuid)
$$, 'a manager can add employees without a login');
select lives_ok($$
  insert into employees (organization_id, full_name, staff_no, user_id)
  values (current_setting('test.org_a')::uuid, 'Staff A', 'E003', 'a4000000-0000-0000-0000-000000000004')
$$, 'an employee can be linked to a login of the same organization');
select throws_ok($$
  insert into employees (organization_id, full_name, user_id)
  values (current_setting('test.org_a')::uuid, 'Outsider', 'b4000000-0000-0000-0000-000000000001')
$$, '23503', null, 'an employee cannot be linked to a login from another organization');
select throws_ok($$
  insert into employees (organization_id, full_name, staff_no) values (current_setting('test.org_a')::uuid, 'Copy', 'e001')
$$, '23505', null, 'staff numbers are unique (case-insensitive)');
select set_config('test.ahmad', (select id::text from employees where full_name = 'Ahmad Izzat' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.aisyah', (select id::text from employees where full_name = 'Nur Aisyah' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.staff_emp', (select id::text from employees where full_name = 'Staff A' and organization_id = current_setting('test.org_a')::uuid), true);

select pg_temp.act_as('a4000000-0000-0000-0000-000000000004');  -- staff A
select is((select count(*) from employees), 1::bigint, 'staff only see their own employee record');
select throws_ok($$ insert into employees (organization_id, full_name) values (current_setting('test.org_a')::uuid, 'X') $$,
  '42501', null, 'staff cannot add employees');

select pg_temp.act_as('b4000000-0000-0000-0000-000000000001');  -- owner B
select is((select count(*) from employees where organization_id = current_setting('test.org_a')::uuid), 0::bigint,
  'another organization cannot see Org A employees');

-- ---------------------------------------------------------------------------
-- relocate_asset()
-- ---------------------------------------------------------------------------
select throws_ok($$ select relocate_asset(current_setting('test.asset')::uuid, null, current_setting('test.hq')::uuid) $$,
  '42501', null, 'another organization cannot relocate Org A assets');

select pg_temp.act_as('a4000000-0000-0000-0000-000000000004');  -- staff A
select throws_ok($$ select relocate_asset(current_setting('test.asset')::uuid, current_setting('test.staff_emp')::uuid, null) $$,
  '42501', null, 'staff cannot relocate assets');

select pg_temp.act_as('a4000000-0000-0000-0000-000000000003');  -- manager A
select lives_ok($$
  select relocate_asset(current_setting('test.asset')::uuid, current_setting('test.ahmad')::uuid,
                        current_setting('test.hq')::uuid, '2026-04-08', 'New laptop')
$$, 'a manager can give an asset to an employee (with a past date)');
select results_eq($$ select assigned_employee_id, location_id, status::text from assets where id = current_setting('test.asset')::uuid $$,
  $$ values (current_setting('test.ahmad')::uuid, current_setting('test.hq')::uuid, 'in_use') $$,
  'the asset now has the holder, the location and status In use');
select results_eq($$ select from_employee_id, to_employee_id, moved_at, moved_by from asset_movements $$,
  $$ values (null::uuid, current_setting('test.ahmad')::uuid, '2026-04-08'::date, 'a4000000-0000-0000-0000-000000000003'::uuid) $$,
  'the move is recorded in the history (from nobody to Ahmad, by the manager)');

select throws_ok($$
  select relocate_asset(current_setting('test.asset')::uuid, current_setting('test.ahmad')::uuid, current_setting('test.hq')::uuid)
$$, 'P0001', 'Nothing changes: choose a different person or location', 'a move must change something');
select throws_ok($$
  select relocate_asset(current_setting('test.asset')::uuid, current_setting('test.aisyah')::uuid, null, current_date + 1)
$$, 'P0001', null, 'the date of a move cannot be in the future');

update employees set is_active = false where id = current_setting('test.aisyah')::uuid;
select throws_ok($$
  select relocate_asset(current_setting('test.asset')::uuid, current_setting('test.aisyah')::uuid, null)
$$, 'P0001', 'Choose an active employee of this organization', 'inactive employees cannot receive assets');

select lives_ok($$
  select relocate_asset(current_setting('test.asset')::uuid, current_setting('test.staff_emp')::uuid,
                        current_setting('test.klang')::uuid, current_date, 'Transfer to Klang')
$$, 'a manager can relocate from one employee to another');

select pg_temp.act_as('a4000000-0000-0000-0000-000000000004');  -- staff A
select is((select count(*) from assets), 1::bigint, 'staff see the asset relocated to them');
select is((select count(*) from asset_movements), 1::bigint, 'staff see the move to them, not older history');

select pg_temp.act_as('a4000000-0000-0000-0000-000000000003');  -- manager A
select lives_ok($$ select relocate_asset(current_setting('test.asset')::uuid, null, current_setting('test.hq')::uuid, current_date, 'Returned') $$,
  'a manager can return an asset to the store');
select is((select status::text from assets where id = current_setting('test.asset')::uuid), 'available',
  'a returned asset is Available again');
select is((select count(*) from asset_movements where asset_id = current_setting('test.asset')::uuid), 3::bigint,
  'the full history is kept (3 moves)');

-- History is append-only and keeps employees alive.
select throws_ok($$
  insert into asset_movements (organization_id, asset_id, to_employee_id)
  values (current_setting('test.org_a')::uuid, current_setting('test.asset')::uuid, current_setting('test.ahmad')::uuid)
$$, '42501', null, 'nobody can write history directly');
select throws_ok($$ delete from asset_movements $$, '42501', null, 'nobody can delete history');
select throws_ok($$ delete from employees where id = current_setting('test.ahmad')::uuid $$,
  '23503', null, 'an employee who appears in the history cannot be deleted');

select * from finish();
rollback;
