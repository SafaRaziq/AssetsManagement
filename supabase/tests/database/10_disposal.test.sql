-- =============================================================================
-- Tests for Phase 6: the disposal workflow (request -> approve -> disposed).
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- Two organizations to prove isolation (the one-company rule comes back at ROLLBACK).
drop index public.organizations_only_one;

select plan(40);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1000000-0000-0000-0000-000000000001', 'p10.owner.a@test.com',   '{"full_name":"Owner A"}'),
  ('a1000000-0000-0000-0000-000000000002', 'p10.admin.a@test.com',   '{"full_name":"Admin A"}'),
  ('a1000000-0000-0000-0000-000000000003', 'p10.manager.a@test.com', '{"full_name":"ICT Officer A"}'),
  ('a1000000-0000-0000-0000-000000000004', 'p10.staff.a@test.com',   '{"full_name":"Staff A"}'),
  ('a1000000-0000-0000-0000-000000000005', 'p10.viewer.a@test.com',  '{"full_name":"Viewer A"}'),
  ('a1000000-0000-0000-0000-000000000006', 'p10.auditor.a@test.com', '{"full_name":"Auditor A"}'),
  ('b1000000-0000-0000-0000-000000000001', 'p10.owner.b@test.com',   '{"full_name":"Owner B"}');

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
    when 'owner'   then 'a1000000-0000-0000-0000-000000000001'::uuid
    when 'admin'   then 'a1000000-0000-0000-0000-000000000002'::uuid
    when 'manager' then 'a1000000-0000-0000-0000-000000000003'::uuid
    when 'staff'   then 'a1000000-0000-0000-0000-000000000004'::uuid
    when 'viewer'  then 'a1000000-0000-0000-0000-000000000005'::uuid
    when 'auditor' then 'a1000000-0000-0000-0000-000000000006'::uuid
    when 'owner_b' then 'b1000000-0000-0000-0000-000000000001'::uuid
  end
$$;
grant execute on function pg_temp.uid(text) to authenticated, anon;

-- Read as the database owner (not limited by RLS).
create function pg_temp.asset(asset_name text) returns public.assets language sql security definer as $$
  select * from public.assets where name = asset_name and organization_id = current_setting('test.org_a')::uuid
$$;
create function pg_temp.request(req_id text) returns public.disposal_requests language sql security definer as $$
  select * from public.disposal_requests where id = current_setting(req_id)::uuid
$$;
grant execute on function pg_temp.asset(text) to authenticated, anon;
grant execute on function pg_temp.request(text) to authenticated, anon;

select pg_temp.act_as(pg_temp.uid('owner'));
select set_config('test.org_a', create_organization('Phase Ten A')::text, true);
select pg_temp.act_as(pg_temp.uid('owner_b'));
select set_config('test.org_b', create_organization('Phase Ten B')::text, true);
select pg_temp.act_as(null);

insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org_a')::uuid, pg_temp.uid('admin'),   'admin'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('manager'), 'asset_manager'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('staff'),   'staff'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('viewer'),  'viewer'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('auditor'), 'auditor');

-- Org A: a category, Staff A's employee record and three assets.
insert into asset_categories (organization_id, name) values (current_setting('test.org_a')::uuid, 'Laptop');
select set_config('test.cat', (select id::text from asset_categories
  where name = 'Laptop' and organization_id = current_setting('test.org_a')::uuid), true);
insert into employees (organization_id, full_name, user_id)
  values (current_setting('test.org_a')::uuid, 'Staff A', pg_temp.uid('staff'));
insert into assets (organization_id, name, category_id) values
  (current_setting('test.org_a')::uuid, 'Old laptop',   current_setting('test.cat')::uuid),
  (current_setting('test.org_a')::uuid, 'Spare laptop', current_setting('test.cat')::uuid),
  (current_setting('test.org_a')::uuid, 'Third laptop', current_setting('test.cat')::uuid);
select set_config('test.old',   (pg_temp.asset('Old laptop')).id::text, true);
select set_config('test.spare', (pg_temp.asset('Spare laptop')).id::text, true);
select set_config('test.third', (pg_temp.asset('Third laptop')).id::text, true);

-- Staff A holds "Old laptop", and it has a planned service.
select pg_temp.act_as(pg_temp.uid('owner'));
select relocate_asset(current_setting('test.old')::uuid, (select id from employees where full_name = 'Staff A'), null);
insert into maintenance_records (organization_id, asset_id, type, title, scheduled_date)
values (current_setting('test.org_a')::uuid, current_setting('test.old')::uuid, 'scheduled', 'Annual service', current_date + 30);

-- ---------------------------------------------------------------------------
-- Step 1: request
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('manager'));
select lives_ok($$
  select set_config('test.req1', request_disposal(current_setting('test.old')::uuid, 'sold', 'Battery swollen, too old', 200)::text, true)
$$, 'an ICT Officer can request a disposal');
select is((pg_temp.request('test.req1')).status::text, 'pending', 'a new request is Pending');
select is((pg_temp.request('test.req1')).requested_by, pg_temp.uid('manager'), 'requested_by is the person asking');
select is((pg_temp.asset('Old laptop')).status::text, 'in_use', 'a request alone does not change the asset');
select throws_ok($$ select request_disposal(current_setting('test.old')::uuid, 'scrapped', 'Again') $$,
  'P0001', 'This asset already has an open disposal request', 'only one open request per asset');
select throws_ok($$ select request_disposal(current_setting('test.spare')::uuid, 'scrapped', '  ') $$,
  'P0001', 'Give a reason', 'a reason is required');
select throws_ok($$
  insert into disposal_requests (organization_id, asset_id, method, reason)
  values (current_setting('test.org_a')::uuid, current_setting('test.spare')::uuid, 'scrapped', 'Direct')
$$, '42501', null, 'nobody can insert requests directly (only through the function)');

select pg_temp.act_as(pg_temp.uid('staff'));
select throws_ok($$ select request_disposal(current_setting('test.old')::uuid, 'scrapped', 'Mine') $$,
  '42501', null, 'Staff cannot request a disposal');
select pg_temp.act_as(pg_temp.uid('viewer'));
select throws_ok($$ select request_disposal(current_setting('test.spare')::uuid, 'scrapped', 'X') $$,
  '42501', null, 'Management / Viewer cannot request a disposal');
select pg_temp.act_as(pg_temp.uid('owner_b'));
select throws_ok($$ select request_disposal(current_setting('test.spare')::uuid, 'scrapped', 'X') $$,
  '42501', null, 'another organization cannot request a disposal of Org A assets');

-- ---------------------------------------------------------------------------
-- Who can see requests
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('viewer'));
select is((select count(*)::int from disposal_requests), 1, 'Management / Viewer can see disposal requests');
select pg_temp.act_as(pg_temp.uid('auditor'));
select is((select count(*)::int from disposal_requests), 1, 'an Auditor can see disposal requests');
select pg_temp.act_as(pg_temp.uid('staff'));
select is((select count(*)::int from disposal_requests), 0, 'Staff cannot see disposal requests');
select pg_temp.act_as(pg_temp.uid('owner_b'));
select is((select count(*)::int from disposal_requests), 0, 'another organization sees none of them');

-- ---------------------------------------------------------------------------
-- Step 2: review (Owner / Admin, never the requester)
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('manager'));
select throws_ok($$ select review_disposal(current_setting('test.req1')::uuid, true) $$,
  '42501', null, 'an ICT Officer cannot approve');
select pg_temp.act_as(pg_temp.uid('owner'));
select throws_ok($$ update disposal_requests set status = 'approved' where id = current_setting('test.req1')::uuid $$,
  '42501', null, 'nobody can change a request directly (only through the functions)');
select throws_ok($$ select review_disposal(current_setting('test.req1')::uuid, false, '') $$,
  'P0001', 'Say why the request is rejected', 'rejecting needs a reason');
select lives_ok($$ select review_disposal(current_setting('test.req1')::uuid, true, 'OK, sell it') $$,
  'the Owner can approve a request of the ICT Officer');
select is((pg_temp.request('test.req1')).status::text, 'approved', 'the request is Approved');
select is((pg_temp.request('test.req1')).reviewed_by, pg_temp.uid('owner'), 'reviewed_by is the approver');
select throws_ok($$ select review_disposal(current_setting('test.req1')::uuid, true) $$,
  'P0001', 'This request is already approved', 'a request is reviewed only once');

-- Separation of duties: an Admin cannot approve their own request.
select pg_temp.act_as(pg_temp.uid('admin'));
select set_config('test.req2', request_disposal(current_setting('test.spare')::uuid, 'donated', 'Give to a school')::text, true);
select throws_ok($$ select review_disposal(current_setting('test.req2')::uuid, true) $$,
  'P0001', 'You cannot approve or reject your own request: another Administrator must do it',
  'an Administrator cannot approve their own request');

-- ---------------------------------------------------------------------------
-- "Disposed" only through the workflow
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('owner'));
select throws_ok($$ update assets set status = 'disposed' where id = current_setting('test.third')::uuid $$,
  'P0001', 'An asset becomes Disposed only by completing an approved disposal request',
  'an asset cannot be set to Disposed directly');
select throws_ok($$
  insert into assets (organization_id, name, category_id, status)
  values (current_setting('test.org_a')::uuid, 'Born disposed', current_setting('test.cat')::uuid, 'disposed')
$$, 'P0001', 'A new asset cannot start as Disposed: use the disposal workflow', 'a new asset cannot start as Disposed');
select throws_ok($$ select complete_disposal(current_setting('test.req2')::uuid) $$,
  'P0001', 'Only an approved request can be completed (this one is pending)', 'a pending request cannot be completed');

-- ---------------------------------------------------------------------------
-- Step 3: complete
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('staff'));
select throws_ok($$ select complete_disposal(current_setting('test.req1')::uuid) $$,
  '42501', null, 'Staff cannot complete a disposal');
select pg_temp.act_as(pg_temp.uid('manager'));
select throws_ok($$ select complete_disposal(current_setting('test.req1')::uuid, current_date + 1) $$,
  'P0001', 'The disposal date cannot be in the future', 'the disposal date cannot be in the future');
select lives_ok($$ select complete_disposal(current_setting('test.req1')::uuid, current_date, 150, 'Sold to Ali, receipt 0012') $$,
  'the ICT Officer can complete an approved disposal');
select is((pg_temp.asset('Old laptop')).status::text, 'disposed', 'the asset is now Disposed');
select is((pg_temp.asset('Old laptop')).assigned_employee_id, null, 'the holder is cleared');
select is((select count(*)::int from asset_movements
  where asset_id = current_setting('test.old')::uuid and reason = 'Returned for disposal' and to_employee_id is null), 1,
  'the return from the last holder is in the relocation history');
select is((select status::text from maintenance_records where asset_id = current_setting('test.old')::uuid), 'cancelled',
  'open maintenance jobs are cancelled');
select is((pg_temp.request('test.req1')).disposal_value, 150.00::numeric(14, 2), 'the amount received is saved');

select pg_temp.act_as(pg_temp.uid('owner'));
select throws_ok($$ update assets set status = 'available' where id = current_setting('test.old')::uuid $$,
  'P0001', 'A disposed asset cannot change its status any more', 'Disposed is final');
select throws_ok($$ select request_disposal(current_setting('test.old')::uuid, 'scrapped', 'Again') $$,
  'P0001', 'This asset is already disposed', 'a disposed asset gets no new request');

-- ---------------------------------------------------------------------------
-- Reject and cancel
-- ---------------------------------------------------------------------------
select lives_ok($$ select review_disposal(current_setting('test.req2')::uuid, false, 'Still useful as a spare') $$,
  'the Owner can reject the Admin''s request (with a reason)');
select pg_temp.act_as(pg_temp.uid('manager'));
select lives_ok($$
  select set_config('test.req3', request_disposal(current_setting('test.spare')::uuid, 'recycled', 'Broken screen')::text, true)
$$, 'after a rejection, the asset can be requested again');

select pg_temp.act_as(pg_temp.uid('owner'));
select set_config('test.req4', request_disposal(current_setting('test.third')::uuid, 'scrapped', 'Water damage')::text, true);
select pg_temp.act_as(pg_temp.uid('manager'));
select throws_ok($$ select cancel_disposal(current_setting('test.req4')::uuid) $$,
  '42501', null, 'an ICT Officer cannot cancel someone else''s request');
select lives_ok($$ select cancel_disposal(current_setting('test.req3')::uuid) $$,
  'the requester can cancel their own request');
select is((pg_temp.request('test.req3')).status::text, 'cancelled', 'the request is Cancelled');

select * from finish();
rollback;
