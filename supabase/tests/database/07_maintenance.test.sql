-- =============================================================================
-- Tests for Phase 5: maintenance records and the automatic asset status.
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- These tests use TWO organizations to prove that one can never see the other's
-- data. The one-company rule is lifted only inside this transaction; it comes
-- back at the ROLLBACK below (it is tested in 06_single_company.test.sql).
drop index public.organizations_only_one;

select plan(33);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a7000000-0000-0000-0000-000000000001', 'p7.owner.a@test.com',   '{"full_name":"Owner A"}'),
  ('a7000000-0000-0000-0000-000000000002', 'p7.manager.a@test.com', '{"full_name":"Manager A"}'),
  ('a7000000-0000-0000-0000-000000000003', 'p7.staff.a@test.com',   '{"full_name":"Staff A"}'),
  ('a7000000-0000-0000-0000-000000000004', 'p7.viewer.a@test.com',  '{"full_name":"Viewer A"}'),
  ('a7000000-0000-0000-0000-000000000005', 'p7.auditor.a@test.com', '{"full_name":"Auditor A"}'),
  ('b7000000-0000-0000-0000-000000000001', 'p7.owner.b@test.com',   '{"full_name":"Owner B"}');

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

-- Short names for the test users.
create function pg_temp.uid(who text) returns uuid language sql as $$
  select case who
    when 'owner'   then 'a7000000-0000-0000-0000-000000000001'::uuid
    when 'manager' then 'a7000000-0000-0000-0000-000000000002'::uuid
    when 'staff'   then 'a7000000-0000-0000-0000-000000000003'::uuid
    when 'viewer'  then 'a7000000-0000-0000-0000-000000000004'::uuid
    when 'auditor' then 'a7000000-0000-0000-0000-000000000005'::uuid
    when 'owner_b' then 'b7000000-0000-0000-0000-000000000001'::uuid
  end
$$;
grant execute on function pg_temp.uid(text) to authenticated, anon;

-- Status of a test asset, read as the database owner (not limited by RLS).
create function pg_temp.status_of(asset_name text) returns text language sql security definer as $$
  select status::text from public.assets
  where name = asset_name and organization_id = current_setting('test.org_a')::uuid
$$;
grant execute on function pg_temp.status_of(text) to authenticated, anon;

select pg_temp.act_as(pg_temp.uid('owner'));
select set_config('test.org_a', create_organization('Phase Seven A')::text, true);
select pg_temp.act_as(pg_temp.uid('owner_b'));
select set_config('test.org_b', create_organization('Phase Seven B')::text, true);
select pg_temp.act_as(null);

insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org_a')::uuid, pg_temp.uid('manager'), 'asset_manager'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('staff'),   'staff'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('viewer'),  'viewer'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('auditor'), 'auditor');

-- Org A: a category, one employee (Staff A's record) and three assets.
insert into asset_categories (organization_id, name) values (current_setting('test.org_a')::uuid, 'Laptop');
select set_config('test.cat', (select id::text from asset_categories
  where name = 'Laptop' and organization_id = current_setting('test.org_a')::uuid), true);
insert into employees (organization_id, full_name, user_id)
  values (current_setting('test.org_a')::uuid, 'Staff A', pg_temp.uid('staff'));
insert into assets (organization_id, name, category_id) values
  (current_setting('test.org_a')::uuid, 'Held laptop',  current_setting('test.cat')::uuid),
  (current_setting('test.org_a')::uuid, 'Store laptop', current_setting('test.cat')::uuid),
  (current_setting('test.org_a')::uuid, 'Lost laptop',  current_setting('test.cat')::uuid);
update assets set status = 'lost' where name = 'Lost laptop';
select set_config('test.held',  (select id::text from assets where name = 'Held laptop'), true);
select set_config('test.store', (select id::text from assets where name = 'Store laptop'), true);
select set_config('test.lost',  (select id::text from assets where name = 'Lost laptop'), true);

-- Staff A holds "Held laptop" (status becomes In use).
select pg_temp.act_as(pg_temp.uid('owner'));
select relocate_asset(current_setting('test.held')::uuid,
  (select id from employees where full_name = 'Staff A'), null);

-- ---------------------------------------------------------------------------
-- Creating records and the rules of the table
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('manager'));
select lives_ok($$
  insert into maintenance_records (organization_id, asset_id, type, title, vendor, cost)
  values (current_setting('test.org_a')::uuid, current_setting('test.held')::uuid, 'repair',
          'Keyboard replacement', 'Tech Dynamic', 180)
$$, 'an ICT Officer can record a repair');
select set_config('test.job1', (select id::text from maintenance_records where title = 'Keyboard replacement'), true);
select is((select status::text from maintenance_records where id = current_setting('test.job1')::uuid), 'scheduled',
  'a new record starts as Scheduled');
select is((select created_by from maintenance_records where id = current_setting('test.job1')::uuid), pg_temp.uid('manager'),
  'created_by is filled in from the login');
select is(pg_temp.status_of('Held laptop'), 'in_use', 'a scheduled job does not change the asset status');

select throws_ok($$
  insert into maintenance_records (organization_id, asset_id, type, title)
  values (current_setting('test.org_a')::uuid, current_setting('test.held')::uuid, 'scheduled', 'Service')
$$, '23514', null, 'a scheduled service needs a planned date');
select throws_ok($$
  insert into maintenance_records (organization_id, asset_id, title, cost)
  values (current_setting('test.org_a')::uuid, current_setting('test.held')::uuid, 'X', -1)
$$, '23514', null, 'the cost cannot be negative');
select throws_ok($$
  insert into maintenance_records (organization_id, asset_id, title, status)
  values (current_setting('test.org_a')::uuid, current_setting('test.held')::uuid, 'X', 'completed')
$$, '23514', null, 'a completed job needs a completion date');
select throws_ok($$
  insert into maintenance_records (organization_id, asset_id, title, started_on, completed_on, status)
  values (current_setting('test.org_a')::uuid, current_setting('test.held')::uuid, 'X', '2026-05-10', '2026-05-01', 'completed')
$$, '23514', null, 'a job cannot finish before it started');
select throws_ok($$
  insert into maintenance_records (organization_id, asset_id, title)
  values (current_setting('test.org_a')::uuid, gen_random_uuid(), 'X')
$$, '23503', null, 'the asset must exist in the same organization');

-- ---------------------------------------------------------------------------
-- The asset status follows the job
-- ---------------------------------------------------------------------------
update maintenance_records set status = 'in_progress', started_on = current_date
 where id = current_setting('test.job1')::uuid;
select is(pg_temp.status_of('Held laptop'), 'under_maintenance', 'starting a job puts the asset Under maintenance');

insert into maintenance_records (organization_id, asset_id, title, status, started_on)
values (current_setting('test.org_a')::uuid, current_setting('test.held')::uuid, 'Battery check', 'in_progress', current_date);
update maintenance_records set status = 'completed', completed_on = current_date
 where id = current_setting('test.job1')::uuid;
select is(pg_temp.status_of('Held laptop'), 'under_maintenance',
  'the asset stays Under maintenance while another job is still running');
update maintenance_records set status = 'completed', completed_on = current_date where title = 'Battery check';
select is(pg_temp.status_of('Held laptop'), 'in_use',
  'when the last job ends, a held asset is In use again');

insert into maintenance_records (organization_id, asset_id, title, status, started_on)
values (current_setting('test.org_a')::uuid, current_setting('test.store')::uuid, 'Screen repair', 'in_progress', current_date);
select is(pg_temp.status_of('Store laptop'), 'under_maintenance', 'a job created as In progress also changes the asset');
update maintenance_records set status = 'cancelled' where title = 'Screen repair';
select is(pg_temp.status_of('Store laptop'), 'available', 'a cancelled job gives a store asset back as Available');

insert into maintenance_records (organization_id, asset_id, title, status, started_on)
values (current_setting('test.org_a')::uuid, current_setting('test.lost')::uuid, 'Search', 'in_progress', current_date);
select is(pg_temp.status_of('Lost laptop'), 'lost', 'a Lost asset keeps its status');

insert into maintenance_records (organization_id, asset_id, type, title, scheduled_date)
values (current_setting('test.org_a')::uuid, current_setting('test.store')::uuid, 'scheduled', 'Annual service', current_date + 30);
select is((select count(*)::int from maintenance_records), 5, 'the manager sees all 5 records');

-- ---------------------------------------------------------------------------
-- Changing records
-- ---------------------------------------------------------------------------
select throws_ok($$
  update maintenance_records set asset_id = current_setting('test.store')::uuid
   where id = current_setting('test.job1')::uuid
$$, '42501', null, 'a record cannot be moved to another asset');
update maintenance_records set cost = 200 where id = current_setting('test.job1')::uuid;
select is((select cost from maintenance_records where id = current_setting('test.job1')::uuid), 200.00::numeric,
  'an ICT Officer can correct a record');
delete from maintenance_records where id = current_setting('test.job1')::uuid;
select is((select count(*)::int from maintenance_records where id = current_setting('test.job1')::uuid), 1,
  'an ICT Officer cannot delete records (only Administrators)');

-- ---------------------------------------------------------------------------
-- Staff: only the records of the asset they hold, read-only
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('staff'));
select is((select count(*)::int from maintenance_records), 2, 'staff see the 2 records of the laptop they hold');
select is((select count(*)::int from maintenance_records where asset_id <> current_setting('test.held')::uuid), 0,
  'staff do not see records of other assets');
select throws_ok($$
  insert into maintenance_records (organization_id, asset_id, title)
  values (current_setting('test.org_a')::uuid, current_setting('test.held')::uuid, 'X')
$$, '42501', null, 'staff cannot create records');

-- ---------------------------------------------------------------------------
-- Viewer and auditor: see everything, change nothing
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('viewer'));
select is((select count(*)::int from maintenance_records), 5, 'the viewer sees all records');
update maintenance_records set title = 'Changed' where id = current_setting('test.job1')::uuid;
select is((select title from maintenance_records where id = current_setting('test.job1')::uuid), 'Keyboard replacement',
  'the viewer cannot edit records');
select throws_ok($$
  insert into maintenance_records (organization_id, asset_id, title)
  values (current_setting('test.org_a')::uuid, current_setting('test.store')::uuid, 'X')
$$, '42501', null, 'the viewer cannot create records');

select pg_temp.act_as(pg_temp.uid('auditor'));
select is((select count(*)::int from maintenance_records), 5, 'the auditor sees all records');
select is((select sum(cost) from maintenance_records), 200.00::numeric, 'the auditor sees the costs');

-- ---------------------------------------------------------------------------
-- Another organization
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('owner_b'));
select is((select count(*)::int from maintenance_records), 0, 'another organization sees no records of Org A');
select throws_ok($$
  insert into maintenance_records (organization_id, asset_id, title)
  values (current_setting('test.org_a')::uuid, current_setting('test.store')::uuid, 'X')
$$, '42501', null, 'another organization cannot add records to Org A');

-- ---------------------------------------------------------------------------
-- Owner: deletes a mistake (and the asset status is put right); disposed assets
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('owner'));
insert into maintenance_records (organization_id, asset_id, title, status, started_on)
values (current_setting('test.org_a')::uuid, current_setting('test.store')::uuid, 'Wrong entry', 'in_progress', current_date);
delete from maintenance_records where title = 'Wrong entry';
select is((select count(*)::int from maintenance_records where title = 'Wrong entry'), 0,
  'an Administrator can delete a record entered by mistake');
select is(pg_temp.status_of('Store laptop'), 'available',
  'deleting a running job gives the asset its normal status back');

-- Disposed only through the Phase 6 workflow: a completed disposal request first
-- (inserted here as the database owner), then the status.
select pg_temp.act_as(null);
insert into disposal_requests (organization_id, asset_id, method, reason, status, disposed_on)
values (current_setting('test.org_a')::uuid, current_setting('test.store')::uuid, 'scrapped', 'Test', 'completed', current_date);
update assets set status = 'disposed' where id = current_setting('test.store')::uuid;
select pg_temp.act_as(pg_temp.uid('owner'));
select throws_ok($$
  insert into maintenance_records (organization_id, asset_id, title)
  values (current_setting('test.org_a')::uuid, current_setting('test.store')::uuid, 'X')
$$, 'P0001', 'A disposed asset cannot get new maintenance records', 'a disposed asset gets no new records');

select pg_temp.act_as(null);
delete from assets where id = current_setting('test.held')::uuid;
select is((select count(*)::int from maintenance_records where asset_id = current_setting('test.held')::uuid), 0,
  'deleting an asset record (a mistake) also deletes its maintenance records');

select * from finish();
rollback;
