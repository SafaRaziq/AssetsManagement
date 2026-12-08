-- =============================================================================
-- RLS + integrity tests for Phase 3 (asset register + photo storage).
-- Run with:  npm run db:test:remote   (or npm run db:test with local Docker)
--
-- Everything runs in one transaction that is rolled back at the end, so the
-- database is left unchanged.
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

-- ---------------------------------------------------------------------------
-- Test users. Org A: owner, asset manager, staff. Org B: owner.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('a3000000-0000-0000-0000-000000000001', 'p3.owner.a@test.com',   '{"full_name":"Owner A"}'),
  ('a3000000-0000-0000-0000-000000000003', 'p3.manager.a@test.com', '{"full_name":"Manager A"}'),
  ('a3000000-0000-0000-0000-000000000004', 'p3.staff.a@test.com',   '{"full_name":"Staff A"}'),
  ('b3000000-0000-0000-0000-000000000001', 'p3.owner.b@test.com',   '{"full_name":"Owner B"}');

-- Impersonation helper: act as a given user (null = back to superuser).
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

select pg_temp.act_as('a3000000-0000-0000-0000-000000000001');
select set_config('test.org_a', create_organization('Phase Three A', 'MYR', 'AAA')::text, true);
select pg_temp.act_as('b3000000-0000-0000-0000-000000000001');
select set_config('test.org_b', create_organization('Phase Three B', 'USD', 'BBB')::text, true);
select pg_temp.act_as(null);

insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org_a')::uuid, 'a3000000-0000-0000-0000-000000000003', 'asset_manager'),
  (current_setting('test.org_a')::uuid, 'a3000000-0000-0000-0000-000000000004', 'staff');

-- Master data for both organizations (inserted as superuser to keep it short).
insert into asset_categories (organization_id, name) values
  (current_setting('test.org_a')::uuid, 'Laptop'),
  (current_setting('test.org_b')::uuid, 'B Trucks');
insert into locations (organization_id, name) values
  (current_setting('test.org_b')::uuid, 'B Warehouse');
select set_config('test.cat_a', (select id::text from asset_categories where name = 'Laptop' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.cat_b', (select id::text from asset_categories where name = 'B Trucks' and organization_id = current_setting('test.org_b')::uuid), true);
select set_config('test.loc_b', (select id::text from locations where name = 'B Warehouse' and organization_id = current_setting('test.org_b')::uuid), true);

-- ---------------------------------------------------------------------------
-- Creating assets and automatic asset tags
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a3000000-0000-0000-0000-000000000003');  -- manager A

select lives_ok($$
  insert into assets (organization_id, name, category_id, purchase_cost, custom_fields)
  values (current_setting('test.org_a')::uuid, 'Laptop One', current_setting('test.cat_a')::uuid, 4200, '{"ram_gb": 16}')
$$, 'asset manager can create an asset');
select lives_ok($$
  insert into assets (organization_id, name, category_id)
  values (current_setting('test.org_a')::uuid, 'Laptop Two', current_setting('test.cat_a')::uuid)
$$, 'asset manager can create a second asset');

select is((select asset_tag from assets where name = 'Laptop One'), 'AAA-00001', 'first asset gets tag PREFIX-00001');
select is((select asset_tag from assets where name = 'Laptop Two'), 'AAA-00002', 'second asset gets the next number');
select is((select created_by from assets where name = 'Laptop One'), 'a3000000-0000-0000-0000-000000000003'::uuid,
  'created_by is filled in from the login');
select is((select status::text from assets where name = 'Laptop One'), 'available', 'new assets are available by default');
select set_config('test.asset_1', (select id::text from assets where name = 'Laptop One'), true);
select set_config('test.asset_2', (select id::text from assets where name = 'Laptop Two'), true);

select throws_ok($$
  insert into assets (organization_id, asset_tag, name, category_id)
  values (current_setting('test.org_a')::uuid, 'FAKE-1', 'Fake tag', current_setting('test.cat_a')::uuid)
$$, '42501', null, 'users cannot choose the asset tag themselves');
select throws_ok($$
  update assets set asset_tag = 'AAA-99999' where id = current_setting('test.asset_1')::uuid
$$, '42501', null, 'the asset tag cannot be changed');

-- Each organization has its own counter.
select pg_temp.act_as('b3000000-0000-0000-0000-000000000001');  -- owner B
insert into assets (organization_id, name, category_id)
values (current_setting('test.org_b')::uuid, 'Truck One', current_setting('test.cat_b')::uuid);
select is((select asset_tag from assets where name = 'Truck One'), 'BBB-00001', 'each organization numbers its own assets');

-- ---------------------------------------------------------------------------
-- Tenant isolation
-- ---------------------------------------------------------------------------
select is((select count(*) from assets where organization_id = current_setting('test.org_a')::uuid), 0::bigint,
  'owner B cannot see Org A assets');
select is_empty($$
  update assets set name = 'Hacked' where organization_id = current_setting('test.org_a')::uuid returning id
$$, 'owner B cannot change Org A assets');
select is_empty($$
  delete from assets where organization_id = current_setting('test.org_a')::uuid returning id
$$, 'owner B cannot delete Org A assets');
select throws_ok($$
  insert into assets (organization_id, name, category_id)
  values (current_setting('test.org_a')::uuid, 'Sneaky', current_setting('test.cat_a')::uuid)
$$, '42501', null, 'owner B cannot create an asset in Org A');

-- Cross-tenant references are impossible (composite foreign keys).
select pg_temp.act_as('a3000000-0000-0000-0000-000000000003');  -- manager A
select throws_ok($$
  insert into assets (organization_id, name, category_id)
  values (current_setting('test.org_a')::uuid, 'Wrong category', current_setting('test.cat_b')::uuid)
$$, '23503', null, 'an asset cannot use another organization''s category');
select throws_ok($$
  update assets set location_id = current_setting('test.loc_b')::uuid where id = current_setting('test.asset_1')::uuid
$$, '23503', null, 'an asset cannot be placed in another organization''s location');

-- ---------------------------------------------------------------------------
-- Staff: only assets assigned to them, read only
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a3000000-0000-0000-0000-000000000004');  -- staff A
select is((select count(*) from assets), 0::bigint, 'staff see no assets while nothing is assigned to them');
select throws_ok($$
  insert into assets (organization_id, name, category_id)
  values (current_setting('test.org_a')::uuid, 'Staff laptop', current_setting('test.cat_a')::uuid)
$$, '42501', null, 'staff cannot create assets');

-- Assign Laptop One to the staff member's employee record (normally done by
-- relocate_asset(), tested in 04_relocations.test.sql).
select pg_temp.act_as(null);
insert into employees (organization_id, full_name, user_id)
values (current_setting('test.org_a')::uuid, 'Staff A', 'a3000000-0000-0000-0000-000000000004');
update assets set assigned_employee_id = (select id from employees where full_name = 'Staff A' and organization_id = current_setting('test.org_a')::uuid), status = 'in_use'
where id = current_setting('test.asset_1')::uuid;

select pg_temp.act_as('a3000000-0000-0000-0000-000000000004');  -- staff A
select is((select count(*) from assets), 1::bigint, 'staff see the asset assigned to them');
select is_empty($$ update assets set name = 'Mine now' returning id $$, 'staff cannot edit their assigned asset');

-- ---------------------------------------------------------------------------
-- Columns users may never set, and data rules
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a3000000-0000-0000-0000-000000000003');  -- manager A
select throws_ok($$
  update assets set assigned_employee_id = null where id = current_setting('test.asset_1')::uuid
$$, '42501', null, 'the holder can only be changed by the check-out/check-in functions');
select throws_ok($$
  update assets set organization_id = current_setting('test.org_b')::uuid where id = current_setting('test.asset_2')::uuid
$$, '42501', null, 'organization_id cannot be changed');
select throws_ok($$
  update assets set status = 'in_use' where id = current_setting('test.asset_2')::uuid
$$, '23514', null, '"In use" needs a holder');
select throws_ok($$
  update assets set status = 'available' where id = current_setting('test.asset_1')::uuid
$$, '23514', null, 'an asset that someone holds cannot be "available"');
select throws_ok($$
  update assets set purchase_cost = -1 where id = current_setting('test.asset_2')::uuid
$$, '23514', null, 'purchase cost cannot be negative');
select throws_ok($$
  update assets set custom_fields = '[1,2]' where id = current_setting('test.asset_2')::uuid
$$, '23514', null, 'custom fields must be a JSON object');
select throws_ok($$
  delete from asset_categories where id = current_setting('test.cat_a')::uuid
$$, '23503', null, 'a category that is used by assets cannot be deleted');

-- ---------------------------------------------------------------------------
-- Photo storage (bucket asset-files, path {org}/{asset}/{file})
-- ---------------------------------------------------------------------------
select lives_ok($$
  insert into storage.objects (bucket_id, name, owner)
  values ('asset-files', current_setting('test.org_a') || '/' || current_setting('test.asset_2') || '/photo.jpg',
          'a3000000-0000-0000-0000-000000000003')
$$, 'asset manager can upload a photo into an asset folder');
select is((select count(*) from storage.objects where bucket_id = 'asset-files'), 1::bigint,
  'asset manager can see the uploaded photo');
select throws_ok($$
  insert into storage.objects (bucket_id, name)
  values ('asset-files', current_setting('test.org_a') || '/not-an-asset/photo.jpg')
$$, '42501', null, 'uploads must go into the folder of an existing asset');

select pg_temp.act_as('a3000000-0000-0000-0000-000000000004');  -- staff A
select throws_ok($$
  insert into storage.objects (bucket_id, name)
  values ('asset-files', current_setting('test.org_a') || '/' || current_setting('test.asset_1') || '/staff.jpg')
$$, '42501', null, 'staff cannot upload files');
select is((select count(*) from storage.objects where bucket_id = 'asset-files'), 0::bigint,
  'staff cannot see photos of assets that are not theirs');

select pg_temp.act_as('b3000000-0000-0000-0000-000000000001');  -- owner B
select is((select count(*) from storage.objects
           where bucket_id = 'asset-files' and name like current_setting('test.org_a') || '/%'), 0::bigint,
  'another organization cannot see Org A photos');

-- ---------------------------------------------------------------------------
-- Deleting: only Owner and Admin
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a3000000-0000-0000-0000-000000000003');  -- manager A
select is_empty($$ delete from assets where id = current_setting('test.asset_2')::uuid returning id $$,
  'an asset manager cannot delete assets');
select pg_temp.act_as('a3000000-0000-0000-0000-000000000001');  -- owner A
select isnt_empty($$ delete from assets where id = current_setting('test.asset_2')::uuid returning id $$,
  'an owner can delete an asset');

select * from finish();
rollback;
