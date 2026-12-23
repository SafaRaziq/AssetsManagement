-- =============================================================================
-- Tests for replacement item / upgrade requests (2026-12-23):
--   submit / review / complete / cancel_item_request(), item_request_list(),
--   RLS and notifications.
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- Two organizations to prove isolation (the one-company rule comes back at ROLLBACK).
drop index public.organizations_only_one;

select plan(28);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a2100000-0000-0000-0000-000000000001', 'p21.admin.a@test.com',   '{"full_name":"Admin A"}'),
  ('a2100000-0000-0000-0000-000000000002', 'p21.manager.a@test.com', '{"full_name":"ICT Officer A"}'),
  ('a2100000-0000-0000-0000-000000000003', 'p21.staff.a@test.com',   '{"full_name":"Staff A"}'),
  ('a2100000-0000-0000-0000-000000000004', 'p21.staff2.a@test.com',  '{"full_name":"Staff Two"}'),
  ('a2100000-0000-0000-0000-000000000005', 'p21.viewer.a@test.com',  '{"full_name":"Viewer A"}'),
  ('b2100000-0000-0000-0000-000000000001', 'p21.admin.b@test.com',   '{"full_name":"Admin B"}');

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
    when 'admin'   then 'a2100000-0000-0000-0000-000000000001'::uuid
    when 'manager' then 'a2100000-0000-0000-0000-000000000002'::uuid
    when 'staff'   then 'a2100000-0000-0000-0000-000000000003'::uuid
    when 'staff2'  then 'a2100000-0000-0000-0000-000000000004'::uuid
    when 'viewer'  then 'a2100000-0000-0000-0000-000000000005'::uuid
    when 'admin_b' then 'b2100000-0000-0000-0000-000000000001'::uuid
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
create function pg_temp.req(n text, k text) returns public.item_requests language sql security definer as $$
  select r.* from public.item_requests r join public.assets a on a.id = r.asset_id
  where a.name = n and r.kind::text = k and a.organization_id = current_setting('test.org_a')::uuid
  order by r.created_at desc limit 1
$$;
grant execute on function pg_temp.inbox(text, text) to authenticated, anon;
grant execute on function pg_temp.asset(text) to authenticated, anon;
grant execute on function pg_temp.req(text, text) to authenticated, anon;

select pg_temp.act_as(pg_temp.uid('admin'));
select set_config('test.org_a', create_organization('Phase TwentyOne A')::text, true);
select pg_temp.act_as(pg_temp.uid('admin_b'));
select set_config('test.org_b', create_organization('Phase TwentyOne B')::text, true);
select pg_temp.act_as(null);

insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org_a')::uuid, pg_temp.uid('manager'), 'asset_manager'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('staff'),   'staff'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('staff2'),  'staff'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('viewer'),  'viewer');

insert into locations (organization_id, name) values
  (current_setting('test.org_a')::uuid, 'P21 Store'),
  (current_setting('test.org_a')::uuid, 'P21 Open office');
select set_config('test.store', (select id::text from locations
  where name = 'P21 Store' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.office', (select id::text from locations
  where name = 'P21 Open office' and organization_id = current_setting('test.org_a')::uuid), true);
insert into asset_categories (organization_id, name) values (current_setting('test.org_a')::uuid, 'P21 Laptop');
select set_config('test.cat', (select id::text from asset_categories
  where name = 'P21 Laptop' and organization_id = current_setting('test.org_a')::uuid), true);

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
-- 1. Sending a request (sections A-E)
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('staff2'));
select throws_like($$ select submit_item_request('replacement', (pg_temp.asset('Laptop repair')).id,
    array['damaged'], null, '[{"description":"Charger","qty":1}]', 'Broken') $$,
  '%assigned to you%', 'someone who does not hold the asset cannot send a request');

select pg_temp.act_as(pg_temp.uid('staff'));
select throws_like($$ select submit_item_request('replacement', (pg_temp.asset('Laptop store')).id,
    array['damaged'], null, '[{"description":"Charger","qty":1}]', 'Broken') $$,
  '%no holder%', 'an asset without a holder cannot get a request');
select throws_like($$ select submit_item_request('replacement', (pg_temp.asset('Laptop repair')).id,
    array['ram'], null, '[{"description":"Charger","qty":1}]', 'Broken') $$,
  '%Unknown reason%', 'an upgrade reason is refused on a replacement request');
select throws_like($$ select submit_item_request('replacement', (pg_temp.asset('Laptop repair')).id,
    array['other'], ' ', '[{"description":"Charger","qty":1}]', 'Broken') $$,
  '%Other%', '"Other" needs a few words');
select throws_like($$ select submit_item_request('replacement', (pg_temp.asset('Laptop repair')).id,
    array['damaged'], null, '[{"description":"  ","qty":1}]', 'Broken') $$,
  '%at least one row%', 'the table needs at least one filled row');
select throws_like($$ select submit_item_request('upgrade', (pg_temp.asset('Laptop upgrade')).id,
    array['ram'], null, '[{"component":"RAM","current":"8 GB","requested":"","qty":1}]', 'Slow') $$,
  '%requested specification%', 'an upgrade row needs the requested specification');
select lives_ok($$ select submit_item_request('replacement', (pg_temp.asset('Laptop repair')).id,
    array['damaged', 'worn_out'], null,
    '[{"description":"Laptop charger","qty":1,"old_returned":true},{"description":"","qty":1}]', 'Charger stopped working') $$,
  'the holder can send a replacement request');
select is((pg_temp.req('Laptop repair', 'replacement')).items,
  '[{"description":"Laptop charger","qty":1,"old_returned":true}]'::jsonb, 'empty rows are dropped, the rest is kept');
select is((pg_temp.req('Laptop repair', 'replacement')).request_no, 1, 'the first replacement form is number 1');
select throws_like($$ select submit_item_request('replacement', (pg_temp.asset('Laptop repair')).id,
    array['lost'], null, '[{"description":"Mouse","qty":1}]', 'Lost') $$,
  '%already has an open%', 'only one open replacement request per asset');
select throws_like($$ insert into item_requests (organization_id, kind, request_no, asset_id, employee_id, reasons, items, problem)
  values (current_setting('test.org_a')::uuid, 'upgrade', 9, (pg_temp.asset('Laptop keep')).id, current_setting('test.emp')::uuid,
          array['ram'], '[{}]', 'x') $$,
  '%permission denied%', 'nobody writes item_requests directly');

-- The ICT Officer sends an upgrade request on behalf of the holder.
select pg_temp.act_as(pg_temp.uid('manager'));
select lives_ok($$ select submit_item_request('upgrade', (pg_temp.asset('Laptop upgrade')).id,
    array['ram', 'storage'], null,
    '[{"component":"RAM","current":"8 GB","requested":"16 GB","qty":1},{"component":"SSD","current":"256 GB","requested":"512 GB","qty":1}]',
    'Too slow for design work') $$,
  'an ICT Officer can send a request on behalf of the holder');
select is((pg_temp.req('Laptop upgrade', 'upgrade')).employee_id, current_setting('test.emp')::uuid,
  'the applicant is the holder, not the ICT Officer');
select is(pg_temp.inbox('admin', 'item_request'), 2, 'Administrators are told about both requests');

-- ---------------------------------------------------------------------------
-- 2. Who sees what
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('staff'));
select is((select count(*)::int from item_request_list()), 2, 'the applicant sees both requests (also the one ICT sent)');
select pg_temp.act_as(pg_temp.uid('staff2'));
select is((select count(*)::int from item_request_list()), 0, 'other staff see none');
select is((select count(*)::int from item_requests), 0, 'other staff read no rows (RLS)');
select pg_temp.act_as(pg_temp.uid('viewer'));
select is((select count(*)::int from item_request_list()), 2, 'Management / Viewer sees all requests');
select pg_temp.act_as(pg_temp.uid('admin_b'));
select is((select count(*)::int from item_request_list()), 0, 'another company sees none');

-- ---------------------------------------------------------------------------
-- 3. Approve / reject / complete / cancel
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('staff'));
select throws_like($$ select review_item_request((pg_temp.req('Laptop repair', 'replacement')).id, true, null) $$,
  '%not allowed%', 'staff cannot approve');
select pg_temp.act_as(pg_temp.uid('manager'));
select throws_like($$ select review_item_request((pg_temp.req('Laptop repair', 'replacement')).id, false, '') $$,
  '%why%', 'rejecting needs a reason');
select throws_like($$ select complete_item_request((pg_temp.req('Laptop repair', 'replacement')).id, 'stock', 'SN1', current_date, 'disposed', null, null) $$,
  '%Only an approved request%', 'a waiting request cannot be completed yet');
select lives_ok($$ select review_item_request((pg_temp.req('Laptop repair', 'replacement')).id, true, null) $$,
  'the ICT Officer approves');
select is(pg_temp.inbox('staff', 'item_request_decided'), 1, 'the applicant is told it is approved');
select throws_like($$ select complete_item_request((pg_temp.req('Laptop repair', 'replacement')).id, 'stock', 'SN1', current_date, 'spare', null, null) $$,
  '%old item%', '"Kept as spare" is an upgrade choice, not a replacement one');
select lives_ok($$ select complete_item_request((pg_temp.req('Laptop repair', 'replacement')).id, 'stock', 'CHG-001', current_date, 'disposed', null, 'Same model') $$,
  'the ICT Officer fills section F: completed');
select is((pg_temp.req('Laptop repair', 'replacement')).status, 'completed'::item_request_status, 'the request is completed');

select pg_temp.act_as(pg_temp.uid('staff'));
select lives_ok($$ select cancel_item_request((pg_temp.req('Laptop upgrade', 'upgrade')).id) $$,
  'the applicant can cancel a waiting request (also one ICT sent for them)');

select * from finish();
rollback;
