-- =============================================================================
-- Tests for the "Damaged" asset status.  Run with: npm run db:test:remote
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
drop index public.organizations_only_one;

select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1600000-0000-0000-0000-000000000001', 'p16.admin@test.com',  '{"full_name":"Admin"}'),
  ('a1600000-0000-0000-0000-000000000002', 'p16.ict@test.com',    '{"full_name":"ICT"}'),
  ('a1600000-0000-0000-0000-000000000003', 'p16.viewer@test.com', '{"full_name":"Viewer"}');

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

-- Status of a test asset, read as the database owner (not limited by RLS).
create function pg_temp.status_of(asset_id text) returns text language sql security definer as $$
  select status::text from public.assets where id = asset_id::uuid
$$;
grant execute on function pg_temp.status_of(text) to authenticated, anon;

select pg_temp.act_as('a1600000-0000-0000-0000-000000000001');
select set_config('test.org', create_organization('Damaged Test')::text, true);
select pg_temp.act_as(null);
insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org')::uuid, 'a1600000-0000-0000-0000-000000000002', 'asset_manager'),
  (current_setting('test.org')::uuid, 'a1600000-0000-0000-0000-000000000003', 'viewer');
insert into asset_categories (organization_id, name) values (current_setting('test.org')::uuid, 'Laptop');
insert into employees (organization_id, full_name) values (current_setting('test.org')::uuid, 'Holder');
insert into assets (organization_id, name, category_id)
  select current_setting('test.org')::uuid, n, (select id from asset_categories where organization_id = current_setting('test.org')::uuid)
  from unnest(array['Store laptop', 'Held laptop']) n;
select set_config('test.store', (select id::text from assets where name = 'Store laptop' and organization_id = current_setting('test.org')::uuid), true);
select set_config('test.held',  (select id::text from assets where name = 'Held laptop'  and organization_id = current_setting('test.org')::uuid), true);

select pg_temp.act_as('a1600000-0000-0000-0000-000000000002');
select relocate_asset(current_setting('test.held')::uuid,
  (select id from employees where organization_id = current_setting('test.org')::uuid), null);

-- Setting Damaged by hand
update assets set status = 'damaged' where id = current_setting('test.store')::uuid;
select is(pg_temp.status_of(current_setting('test.store')), 'damaged', 'an ICT Officer can mark a store asset Damaged');
update assets set status = 'damaged' where id = current_setting('test.held')::uuid;
select is(pg_temp.status_of(current_setting('test.held')), 'damaged', 'a held asset can be Damaged (holder kept)');
select isnt((select assigned_employee_id from assets where id = current_setting('test.held')::uuid), null, '... and keeps its holder');

select pg_temp.act_as('a1600000-0000-0000-0000-000000000003');
update assets set status = 'available' where id = current_setting('test.store')::uuid;
select is(pg_temp.status_of(current_setting('test.store')), 'damaged', 'Management / Viewer cannot change the status');

-- Repair: Damaged -> Under maintenance -> back in service
select pg_temp.act_as('a1600000-0000-0000-0000-000000000002');
insert into maintenance_records (organization_id, asset_id, title, status, started_on)
  values (current_setting('test.org')::uuid, current_setting('test.held')::uuid, 'Fix screen', 'in_progress', current_date);
select is(pg_temp.status_of(current_setting('test.held')), 'under_maintenance', 'a repair In progress: Damaged becomes Under maintenance');
update maintenance_records set status = 'completed', completed_on = current_date where title = 'Fix screen';
select is(pg_temp.status_of(current_setting('test.held')), 'in_use', 'repair completed: back In use for the same holder');

insert into maintenance_records (organization_id, asset_id, title, status, started_on)
  values (current_setting('test.org')::uuid, current_setting('test.store')::uuid, 'Fix store', 'in_progress', current_date);
update maintenance_records set status = 'completed', completed_on = current_date where title = 'Fix store';
select is(pg_temp.status_of(current_setting('test.store')), 'available', 'repair completed, nobody holds it: Available');

-- The rules that did not change
select throws_ok($$ update assets set status = 'in_use' where id = current_setting('test.store')::uuid $$,
  '23514', null, '"In use" still needs a holder');
select throws_ok($$ update assets set status = 'available' where id = current_setting('test.held')::uuid $$,
  '23514', null, '"Available" still means nobody holds it');

select * from finish();
rollback;
