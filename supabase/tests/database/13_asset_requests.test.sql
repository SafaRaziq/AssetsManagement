-- =============================================================================
-- Tests for asset requests (2026-12-17):
--   the "Open for asset requests" tick, requestable_assets(), request_asset(),
--   review_asset_request(), cancel_asset_request(), RLS and notifications.
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- Two organizations to prove isolation (the one-company rule comes back at ROLLBACK).
drop index public.organizations_only_one;

select plan(44);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1300000-0000-0000-0000-000000000001', 'p13.admin.a@test.com',   '{"full_name":"Admin A"}'),
  ('a1300000-0000-0000-0000-000000000002', 'p13.manager.a@test.com', '{"full_name":"ICT Officer A"}'),
  ('a1300000-0000-0000-0000-000000000003', 'p13.staff.a@test.com',   '{"full_name":"Staff A"}'),
  ('a1300000-0000-0000-0000-000000000004', 'p13.staff2.a@test.com',  '{"full_name":"Staff Two"}'),
  ('a1300000-0000-0000-0000-000000000005', 'p13.viewer.a@test.com',  '{"full_name":"Viewer A"}'),
  ('a1300000-0000-0000-0000-000000000006', 'p13.nostaff.a@test.com', '{"full_name":"No Record"}'),
  ('b1300000-0000-0000-0000-000000000001', 'p13.admin.b@test.com',   '{"full_name":"Admin B"}');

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
    when 'admin'   then 'a1300000-0000-0000-0000-000000000001'::uuid
    when 'manager' then 'a1300000-0000-0000-0000-000000000002'::uuid
    when 'staff'   then 'a1300000-0000-0000-0000-000000000003'::uuid
    when 'staff2'  then 'a1300000-0000-0000-0000-000000000004'::uuid
    when 'viewer'  then 'a1300000-0000-0000-0000-000000000005'::uuid
    when 'nostaff' then 'a1300000-0000-0000-0000-000000000006'::uuid
    when 'admin_b' then 'b1300000-0000-0000-0000-000000000001'::uuid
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
create function pg_temp.req(n text) returns public.asset_requests language sql security definer as $$
  select r.* from public.asset_requests r join public.assets a on a.id = r.asset_id
  where a.name = n and a.organization_id = current_setting('test.org_a')::uuid
  order by r.created_at desc limit 1
$$;
grant execute on function pg_temp.inbox(text, text) to authenticated, anon;
grant execute on function pg_temp.asset(text) to authenticated, anon;
grant execute on function pg_temp.req(text) to authenticated, anon;

select pg_temp.act_as(pg_temp.uid('admin'));
select set_config('test.org_a', create_organization('Phase Thirteen A')::text, true);
select pg_temp.act_as(pg_temp.uid('admin_b'));
select set_config('test.org_b', create_organization('Phase Thirteen B')::text, true);
select pg_temp.act_as(null);

insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org_a')::uuid, pg_temp.uid('manager'), 'asset_manager'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('staff'),   'staff'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('staff2'),  'staff'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('viewer'),  'viewer'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('nostaff'), 'staff');

insert into locations (organization_id, name) values
  (current_setting('test.org_a')::uuid, 'P13 Store'),
  (current_setting('test.org_a')::uuid, 'P13 Open office');
select set_config('test.store', (select id::text from locations
  where name = 'P13 Store' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.office', (select id::text from locations
  where name = 'P13 Open office' and organization_id = current_setting('test.org_a')::uuid), true);
insert into asset_categories (organization_id, name) values
  (current_setting('test.org_a')::uuid, 'P13 Laptop'),
  (current_setting('test.org_b')::uuid, 'P13 Laptop');
select set_config('test.cat', (select id::text from asset_categories
  where name = 'P13 Laptop' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.cat_b', (select id::text from asset_categories
  where name = 'P13 Laptop' and organization_id = current_setting('test.org_b')::uuid), true);

-- Staff A sits in the open office; Staff Two has a record without a room; "nostaff" has none.
insert into employees (organization_id, full_name, user_id, location_id) values
  (current_setting('test.org_a')::uuid, 'Staff A',   pg_temp.uid('staff'),   current_setting('test.office')::uuid),
  (current_setting('test.org_a')::uuid, 'Staff Two', pg_temp.uid('staff2'),  null),
  (current_setting('test.org_a')::uuid, 'Viewer A',  pg_temp.uid('viewer'),  null),
  (current_setting('test.org_a')::uuid, 'ICT A',     pg_temp.uid('manager'), null);

insert into assets (organization_id, name, category_id, location_id, requestable, purchase_cost) values
  (current_setting('test.org_a')::uuid, 'Spare laptop 1', current_setting('test.cat')::uuid, current_setting('test.store')::uuid, true, 4000),
  (current_setting('test.org_a')::uuid, 'Spare laptop 2', current_setting('test.cat')::uuid, current_setting('test.store')::uuid, true, 4000),
  (current_setting('test.org_a')::uuid, 'Spare laptop 3', current_setting('test.cat')::uuid, current_setting('test.store')::uuid, true, 4000),
  (current_setting('test.org_a')::uuid, 'Server spare',   current_setting('test.cat')::uuid, current_setting('test.store')::uuid, false, 9000),
  (current_setting('test.org_a')::uuid, 'In repair',      current_setting('test.cat')::uuid, current_setting('test.store')::uuid, true, 4000);
update assets set status = 'under_maintenance' where name = 'In repair';
insert into assets (organization_id, name, category_id, requestable) values
  (current_setting('test.org_b')::uuid, 'B spare laptop', current_setting('test.cat_b')::uuid, true);

-- ---------------------------------------------------------------------------
-- 1. The tick and the list of requestable assets
-- ---------------------------------------------------------------------------
select is((select requestable from assets where name = 'Spare laptop 1' limit 1), true, 'an asset can be marked requestable');
select pg_temp.act_as(null);
select is((select requestable from assets where name = 'B spare laptop'), true, 'setup ok');
insert into assets (organization_id, name, category_id) values
  (current_setting('test.org_a')::uuid, 'Default asset', current_setting('test.cat')::uuid);
select is((pg_temp.asset('Default asset')).requestable, false, 'new assets are NOT requestable by default');

select pg_temp.act_as(pg_temp.uid('staff'));
select is((select count(*)::int from assets), 0, 'Staff still cannot read the asset register');
select is((select count(*)::int from requestable_assets()), 3,
  'Staff see the 3 requestable, available assets (not the unticked one, not the one in repair)');
select is((select count(*)::int from requestable_assets() where name = 'B spare laptop'), 0,
  'another company''s assets are never offered');
select pg_temp.act_as(pg_temp.uid('manager'));
select lives_ok($$ update assets set requestable = true where name = 'Default asset' $$,
  'an ICT Officer can tick "Open for asset requests"');
select pg_temp.act_as(pg_temp.uid('staff'));
select is_empty($$ update assets set requestable = false where name = 'Spare laptop 1' returning id $$,
  'Staff cannot change the tick');

-- Photos: Staff may read the photo of an asset open for requests, not of other assets.
select pg_temp.act_as(null);
update assets set photo_path = 'org/x/photo-open.jpg' where name = 'Spare laptop 3';
update assets set photo_path = 'org/x/photo-closed.jpg' where name = 'Server spare';
select pg_temp.act_as(pg_temp.uid('staff'));
select ok(is_visible_display_photo('org/x/photo-open.jpg'), 'Staff may see the photo of an asset open for requests');
select ok(not is_visible_display_photo('org/x/photo-closed.jpg'), 'but not the photo of an asset that is not');

-- No photo of its own? It borrows the photo of another asset of the same model.
select pg_temp.act_as(null);
insert into brands (organization_id, name) values (current_setting('test.org_a')::uuid, 'P13 Dell');
insert into models (organization_id, brand_id, name)
  select current_setting('test.org_a')::uuid, id, 'P13 Latitude' from brands
  where name = 'P13 Dell' and organization_id = current_setting('test.org_a')::uuid;
update assets set brand_id = m.brand_id, model_id = m.id, photo_path = case when assets.name = 'Server spare' then 'org/x/model-photo.jpg' end
  from models m where m.name = 'P13 Latitude' and m.organization_id = current_setting('test.org_a')::uuid
  and assets.name in ('Spare laptop 2', 'Server spare');
select pg_temp.act_as(pg_temp.uid('staff'));
select is((select photo_path from requestable_assets() where name = 'Spare laptop 2'), 'org/x/model-photo.jpg',
  'an asset without a photo shows the photo of the same model');
select ok(is_visible_display_photo('org/x/model-photo.jpg'), 'and Staff may read that photo');
select is((select photo_path from asset_display_photos(array[(pg_temp.asset('Spare laptop 2')).id, (pg_temp.asset('Server spare')).id])),
  'org/x/model-photo.jpg', 'asset_display_photos() only returns pictures of assets Staff may see');

-- ---------------------------------------------------------------------------
-- 2. Asking for an asset
-- ---------------------------------------------------------------------------
select throws_ok(format('select request_asset(%L, %L)', (pg_temp.asset('Server spare')).id, 'Need it'),
  'P0001', 'This asset is not available for request', 'an unticked asset cannot be requested');
select throws_ok(format('select request_asset(%L, %L)', (pg_temp.asset('In repair')).id, 'Need it'),
  'P0001', 'This asset is not available for request right now (it is not in the store)',
  'an asset that is not Available cannot be requested');
select throws_ok(format('select request_asset(%L, %L)', (pg_temp.asset('Spare laptop 1')).id, '  '),
  'P0001', 'Say why you need this asset', 'a reason is required');
select lives_ok(format('select request_asset(%L, %L)', (pg_temp.asset('Spare laptop 1')).id, 'My laptop broke'),
  'Staff can request a requestable, available asset');
select throws_ok(format('select request_asset(%L, %L)', (pg_temp.asset('Spare laptop 1')).id, 'Again'),
  'P0001', 'You have already asked for this asset: wait for the answer', 'no double request');
select is((select requested_by_me from requestable_assets() where name = 'Spare laptop 1'), true,
  'the list shows the asset as asked for by me');
select throws_ok($$ insert into asset_requests (organization_id, asset_id, employee_id, reason)
  values (current_setting('test.org_a')::uuid, (pg_temp.asset('Spare laptop 2')).id,
          (pg_temp.asset('Spare laptop 2')).id, 'x') $$,
  '42501', null, 'requests cannot be written directly');

select pg_temp.act_as(pg_temp.uid('staff2'));
select throws_ok(format('select request_asset(%L, %L)', (pg_temp.asset('Spare laptop 1')).id, 'Me too'),
  'P0001', 'Someone else has already asked for this asset: it is waiting for approval',
  'first come, first served: one waiting request per asset');
select is((select count(*)::int from asset_requests), 0, 'Staff do not see other people''s requests');

select pg_temp.act_as(pg_temp.uid('nostaff'));
select throws_ok(format('select request_asset(%L, %L)', (pg_temp.asset('Spare laptop 2')).id, 'Need it'),
  'P0001', 'You need a staff record first: My profile → Register me as staff',
  'a login without a staff record must register first');

select pg_temp.act_as(pg_temp.uid('admin_b'));
select throws_ok(format('select request_asset(%L, %L)', (pg_temp.asset('Spare laptop 2')).id, 'Spy'),
  '42501', null, 'another company cannot request our assets');

select is(pg_temp.inbox('admin', 'asset_request'), 1, 'Administrators are told about the new request');
select is(pg_temp.inbox('manager', 'asset_request'), 1, 'ICT Officers are told too');
select is(pg_temp.inbox('staff', 'asset_request'), 0, 'the requester is not');

-- ---------------------------------------------------------------------------
-- 3. Deciding
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('viewer'));
select is((select count(*)::int from asset_requests), 1, 'Management can see all requests');
select throws_ok(format('select review_asset_request(%L, true)', (pg_temp.req('Spare laptop 1')).id),
  '42501', null, 'Management cannot approve');

select pg_temp.act_as(pg_temp.uid('manager'));
select throws_ok(format('select review_asset_request(%L, false, %L)', (pg_temp.req('Spare laptop 1')).id, ' '),
  'P0001', 'Say why the request is rejected', 'a rejection needs a reason');
select lives_ok(format('select review_asset_request(%L, true)', (pg_temp.req('Spare laptop 1')).id),
  'an ICT Officer can approve');
select is((pg_temp.req('Spare laptop 1')).status::text, 'approved', 'the request is approved');
select is((pg_temp.asset('Spare laptop 1')).status::text, 'in_use', 'the asset is now In use');
select is((pg_temp.asset('Spare laptop 1')).location_id, current_setting('test.office')::uuid,
  'it moved to the requester''s room');
select is((select count(*)::int from asset_movements where asset_id = (pg_temp.asset('Spare laptop 1')).id
  and reason = 'Asset request approved'), 1, 'the hand-over is in the relocation history');
select is(pg_temp.inbox('staff', 'asset_request_decided'), 1, 'the requester is told');
select is(pg_temp.inbox('admin', 'asset_request'), 0, 'the "please decide" notifications are archived');

select pg_temp.act_as(pg_temp.uid('staff'));
select is((select count(*)::int from requestable_assets() where name = 'Spare laptop 1'), 0,
  'a handed-out asset is no longer offered');

-- The ICT Officer asks for one themselves: they may not approve it, an Administrator may reject it.
select pg_temp.act_as(pg_temp.uid('manager'));
select lives_ok(format('select request_asset(%L, %L)', (pg_temp.asset('Spare laptop 2')).id, 'Test machine'),
  'an ICT Officer can also request an asset');
select throws_ok(format('select review_asset_request(%L, true)', (pg_temp.req('Spare laptop 2')).id),
  'P0001', 'You cannot decide on your own request: another Administrator or ICT Officer must do it',
  'nobody decides on their own request');
select pg_temp.act_as(pg_temp.uid('admin'));
select lives_ok(format('select review_asset_request(%L, false, %L)', (pg_temp.req('Spare laptop 2')).id, 'Use the lab PC'),
  'an Administrator can reject with a reason');

-- ---------------------------------------------------------------------------
-- 4. Cancelling
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('staff2'));
select lives_ok(format('select request_asset(%L, %L)', (pg_temp.asset('Spare laptop 3')).id, 'New joiner'),
  'Staff Two asks for laptop 3');
select lives_ok(format('select cancel_asset_request(%L)', (pg_temp.req('Spare laptop 3')).id),
  'the requester can cancel a waiting request');
select is((pg_temp.req('Spare laptop 3')).status::text, 'cancelled', 'the request is cancelled');

select * from finish();
rollback;
