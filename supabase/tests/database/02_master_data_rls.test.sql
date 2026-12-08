-- =============================================================================
-- RLS + integrity tests for Phase 2 (departments, locations, asset categories,
-- custom field definitions).
-- Run with:  npm run db:test   (local)   or   npx supabase test db --remote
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

select plan(36);

-- ---------------------------------------------------------------------------
-- Test users. Org A: owner, asset manager, staff. Org B: owner.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('a2000000-0000-0000-0000-000000000001', 'p2.owner.a@test.com',   '{"full_name":"Owner A"}'),
  ('a2000000-0000-0000-0000-000000000003', 'p2.manager.a@test.com', '{"full_name":"Manager A"}'),
  ('a2000000-0000-0000-0000-000000000004', 'p2.staff.a@test.com',   '{"full_name":"Staff A"}'),
  ('b2000000-0000-0000-0000-000000000001', 'p2.owner.b@test.com',   '{"full_name":"Owner B"}');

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

select pg_temp.act_as('a2000000-0000-0000-0000-000000000001');
select set_config('test.org_a', create_organization('Phase Two A')::text, true);
select pg_temp.act_as('b2000000-0000-0000-0000-000000000001');
select set_config('test.org_b', create_organization('Phase Two B')::text, true);
select pg_temp.act_as(null);

insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org_a')::uuid, 'a2000000-0000-0000-0000-000000000003', 'asset_manager'),
  (current_setting('test.org_a')::uuid, 'a2000000-0000-0000-0000-000000000004', 'staff');

-- Some Org B data, created by Org B's owner.
select pg_temp.act_as('b2000000-0000-0000-0000-000000000001');
insert into departments (organization_id, name) values (current_setting('test.org_b')::uuid, 'B Finance');
insert into locations (organization_id, name) values (current_setting('test.org_b')::uuid, 'B Warehouse');
insert into asset_categories (organization_id, name) values (current_setting('test.org_b')::uuid, 'B Trucks');
select set_config('test.cat_b', (select id::text from asset_categories where name = 'B Trucks' and organization_id = current_setting('test.org_b')::uuid), true);
select set_config('test.loc_b', (select id::text from locations where name = 'B Warehouse' and organization_id = current_setting('test.org_b')::uuid), true);

-- ---------------------------------------------------------------------------
-- Asset Manager can create master data
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a2000000-0000-0000-0000-000000000003');  -- manager A

select lives_ok($$
  insert into departments (organization_id, name, code, head_user_id)
  values (current_setting('test.org_a')::uuid, 'Finance', 'FIN', 'a2000000-0000-0000-0000-000000000004')
$$, 'asset manager can create a department (with a member as head)');

select lives_ok($$
  insert into locations (organization_id, name) values (current_setting('test.org_a')::uuid, 'HQ Building')
$$, 'asset manager can create a top-level location');
select set_config('test.loc_hq', (select id::text from locations where name = 'HQ Building' and organization_id = current_setting('test.org_a')::uuid), true);

select lives_ok($$
  insert into locations (organization_id, parent_id, name)
  values (current_setting('test.org_a')::uuid, current_setting('test.loc_hq')::uuid, 'Floor 1')
$$, 'asset manager can create a sub-location');
select set_config('test.loc_f1', (select id::text from locations where name = 'Floor 1' and organization_id = current_setting('test.org_a')::uuid), true);

select lives_ok($$
  insert into asset_categories (organization_id, name, code, useful_life_months)
  values (current_setting('test.org_a')::uuid, 'Vehicle', 'VEH', 96)
$$, 'asset manager can create a category');
select set_config('test.cat_a', (select id::text from asset_categories where name = 'Vehicle' and organization_id = current_setting('test.org_a')::uuid), true);

select lives_ok($$
  insert into custom_field_definitions (organization_id, category_id, field_key, label, field_type)
  values (current_setting('test.org_a')::uuid, current_setting('test.cat_a')::uuid, 'plate_number', 'Plate number', 'text')
$$, 'asset manager can create a custom field');

select lives_ok($$
  insert into custom_field_definitions (organization_id, category_id, field_key, label, field_type, options)
  values (current_setting('test.org_a')::uuid, current_setting('test.cat_a')::uuid, 'fuel', 'Fuel', 'select', '["Petrol","Diesel"]')
$$, 'a select field with options is accepted');

-- ---------------------------------------------------------------------------
-- Tenant isolation
-- ---------------------------------------------------------------------------
select is((select count(*) from departments), 1::bigint, 'manager A sees only Org A departments');
select is((select count(*) from locations), 2::bigint, 'manager A sees only Org A locations');
select is((select count(*) from asset_categories), 1::bigint, 'manager A sees only Org A categories');

select pg_temp.act_as('b2000000-0000-0000-0000-000000000001');  -- owner B
select is((select count(*) from departments where organization_id = current_setting('test.org_a')::uuid), 0::bigint,
  'owner B cannot see Org A departments');
select is((select count(*) from custom_field_definitions where organization_id = current_setting('test.org_a')::uuid), 0::bigint,
  'owner B cannot see Org A custom fields');
select throws_ok($$
  insert into asset_categories (organization_id, name) values (current_setting('test.org_a')::uuid, 'Sneaky')
$$, '42501', null, 'owner B cannot create a category in Org A');
select is_empty($$
  update asset_categories set name = 'Hacked' where organization_id = current_setting('test.org_a')::uuid returning id
$$, 'owner B cannot rename Org A categories');
select is_empty($$
  delete from locations where organization_id = current_setting('test.org_a')::uuid returning id
$$, 'owner B cannot delete Org A locations');

-- ---------------------------------------------------------------------------
-- Staff: read only
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a2000000-0000-0000-0000-000000000004');  -- staff A
select is((select count(*) from asset_categories), 1::bigint, 'staff can read categories');
select is((select count(*) from custom_field_definitions), 2::bigint, 'staff can read custom fields');
select throws_ok($$
  insert into departments (organization_id, name) values (current_setting('test.org_a')::uuid, 'Staff dept')
$$, '42501', null, 'staff cannot create a department');
select is_empty($$ update locations set name = 'Renamed' returning id $$, 'staff cannot update locations');
select is_empty($$ delete from asset_categories returning id $$, 'staff cannot delete categories');

-- ---------------------------------------------------------------------------
-- Cross-tenant references are impossible (composite foreign keys)
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a2000000-0000-0000-0000-000000000003');  -- manager A
select throws_ok($$
  insert into custom_field_definitions (organization_id, category_id, field_key, label, field_type)
  values (current_setting('test.org_a')::uuid, current_setting('test.cat_b')::uuid, 'x', 'X', 'text')
$$, '23503', null, 'a custom field cannot point to another organization''s category');
select throws_ok($$
  insert into locations (organization_id, parent_id, name)
  values (current_setting('test.org_a')::uuid, current_setting('test.loc_b')::uuid, 'Inside B')
$$, '23503', null, 'a location cannot be placed inside another organization''s location');
select throws_ok($$
  insert into departments (organization_id, name, head_user_id)
  values (current_setting('test.org_a')::uuid, 'Ops', 'b2000000-0000-0000-0000-000000000001')
$$, '23503', null, 'a department head must be a member of the same organization');

-- ---------------------------------------------------------------------------
-- Data rules
-- ---------------------------------------------------------------------------
select throws_ok($$
  insert into departments (organization_id, name) values (current_setting('test.org_a')::uuid, 'FINANCE')
$$, '23505', null, 'department names are unique per organization (case-insensitive)');
select lives_ok($$
  insert into locations (organization_id, parent_id, name)
  values (current_setting('test.org_a')::uuid, current_setting('test.loc_hq')::uuid, 'Floor 2')
$$, 'the same parent can have several differently named children');
select throws_ok($$
  insert into locations (organization_id, name) values (current_setting('test.org_a')::uuid, 'hq building')
$$, '23505', null, 'two top-level locations cannot have the same name');
select throws_ok($$
  update locations set parent_id = current_setting('test.loc_f1')::uuid where id = current_setting('test.loc_hq')::uuid
$$, 'P0001', null, 'a location cannot be moved inside its own sub-location (no loops)');
select throws_ok($$
  insert into custom_field_definitions (organization_id, category_id, field_key, label, field_type)
  values (current_setting('test.org_a')::uuid, current_setting('test.cat_a')::uuid, 'colour', 'Colour', 'select')
$$, '23514', null, 'a select field needs a list of options');
select throws_ok($$
  insert into custom_field_definitions (organization_id, category_id, field_key, label, field_type)
  values (current_setting('test.org_a')::uuid, current_setting('test.cat_a')::uuid, 'Bad Key!', 'Bad', 'text')
$$, '23514', null, 'field keys must be lowercase letters, digits and underscores');
select throws_ok($$
  insert into custom_field_definitions (organization_id, category_id, field_key, label, field_type)
  values (current_setting('test.org_a')::uuid, current_setting('test.cat_a')::uuid, 'plate_number', 'Again', 'text')
$$, '23505', null, 'a field key is unique within its category');

-- Columns that may never change after creation (no UPDATE privilege).
select throws_ok($$
  update custom_field_definitions set field_key = 'renamed' where field_key = 'plate_number'
$$, '42501', null, 'a custom field''s key cannot be changed');
select throws_ok($$
  update asset_categories set organization_id = current_setting('test.org_b')::uuid
$$, '42501', null, 'organization_id cannot be changed');

-- ---------------------------------------------------------------------------
-- Deleting
-- ---------------------------------------------------------------------------
select throws_ok($$
  delete from locations where id = current_setting('test.loc_hq')::uuid
$$, '23503', null, 'a location that still has sub-locations cannot be deleted');
select isnt_empty($$
  delete from asset_categories where id = current_setting('test.cat_a')::uuid returning id
$$, 'asset manager can delete a category');
select is((select count(*) from custom_field_definitions), 0::bigint,
  'deleting a category also deletes its custom fields');

-- When the head of a department leaves the organization, the head is cleared.
select pg_temp.act_as(null);
delete from organization_members where user_id = 'a2000000-0000-0000-0000-000000000004';
select is((select head_user_id from departments where name = 'Finance' and organization_id = current_setting('test.org_a')::uuid), null::uuid,
  'department head is cleared when that person leaves the organization');

-- Suspended managers lose write access.
update organization_members set status = 'suspended' where user_id = 'a2000000-0000-0000-0000-000000000003';
select pg_temp.act_as('a2000000-0000-0000-0000-000000000003');
select is((select count(*) from departments), 0::bigint, 'a suspended manager cannot read master data');

select * from finish();
rollback;
