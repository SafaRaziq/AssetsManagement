-- =============================================================================
-- Tests for notifications (bell in the top bar): disposal messages, RLS, clean-up.
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- Two organizations to prove isolation (the one-company rule comes back at ROLLBACK).
drop index public.organizations_only_one;

select plan(24);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1000000-0000-0000-0000-000000000001', 'p11.owner.a@test.com',   '{"full_name":"Owner A"}'),
  ('a1000000-0000-0000-0000-000000000002', 'p11.admin.a@test.com',   '{"full_name":"Admin A"}'),
  ('a1000000-0000-0000-0000-000000000003', 'p11.manager.a@test.com', '{"full_name":"ICT Officer A"}'),
  ('a1000000-0000-0000-0000-000000000004', 'p11.staff.a@test.com',   '{"full_name":"Staff A"}'),
  ('a1000000-0000-0000-0000-000000000005', 'p11.viewer.a@test.com',  '{"full_name":"Viewer A"}'),
  ('a1000000-0000-0000-0000-000000000006', 'p11.auditor.a@test.com', '{"full_name":"Auditor A"}'),
  ('b1000000-0000-0000-0000-000000000001', 'p11.owner.b@test.com',   '{"full_name":"Owner B"}');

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
select set_config('test.org_a', create_organization('Phase Eleven A')::text, true);
select pg_temp.act_as(pg_temp.uid('owner_b'));
select set_config('test.org_b', create_organization('Phase Eleven B')::text, true);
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

-- How many notifications of this kind does this person have (inbox = not archived)?
-- Read as the database owner (not limited by RLS).
create function pg_temp.inbox(who text, k text) returns int language sql security definer as $$
  select count(*)::int from public.notifications
  where user_id = pg_temp.uid(who) and kind::text = k and archived_at is null
$$;
create function pg_temp.archived(who text, k text) returns int language sql security definer as $$
  select count(*)::int from public.notifications
  where user_id = pg_temp.uid(who) and kind::text = k and archived_at is not null
$$;
grant execute on function pg_temp.inbox(text, text) to authenticated, anon;
grant execute on function pg_temp.archived(text, text) to authenticated, anon;

-- ---------------------------------------------------------------------------
-- 1. A new disposal request tells the Administrators (not the requester)
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('manager'));
select set_config('test.req1', request_disposal(current_setting('test.old')::uuid, 'sold', 'Too old', 100)::text, true);
select is(pg_temp.inbox('owner', 'disposal_pending'), 1, 'the Owner is told a disposal waits for approval');
select is(pg_temp.inbox('admin', 'disposal_pending'), 1, 'the Administrator is told too');
select is(pg_temp.inbox('manager', 'disposal_pending'), 0, 'the requester is not told about their own request');
select is((select count(*)::int from notifications where user_id in (pg_temp.uid('staff'), pg_temp.uid('viewer'), pg_temp.uid('auditor'))),
  0, 'Staff, Viewer and Auditor get nothing');

select pg_temp.act_as(pg_temp.uid('admin'));
select set_config('test.req2', request_disposal(current_setting('test.spare')::uuid, 'scrapped', 'Broken screen')::text, true);
select is(pg_temp.inbox('admin', 'disposal_pending'), 1, 'an Administrator who asks is not told about their own request');
select is(pg_temp.inbox('owner', 'disposal_pending'), 2, '... but the Owner is');

-- ---------------------------------------------------------------------------
-- 2. Row Level Security: own notifications only, and only read/archive/delete
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('owner'));
select is((select count(*)::int from notifications), 2, 'the Owner sees exactly their own 2 notifications');
select throws_ok(
  format($f$insert into notifications (organization_id, user_id, kind, title, link) values (%L, %L, 'disposal_pending', 'Fake', '/x')$f$,
    current_setting('test.org_a'), pg_temp.uid('owner')),
  '42501', null, 'users cannot write notifications themselves');
select throws_ok($$ update notifications set title = 'Changed' $$, '42501', null, 'users cannot change the text');
select lives_ok($$ update notifications set read_at = now() $$, 'users can mark their notifications as read');
select is((select count(*)::int from notifications where read_at is null), 0, '... and they are read');

select pg_temp.act_as(pg_temp.uid('manager'));
delete from notifications where user_id = pg_temp.uid('owner');
select is(pg_temp.inbox('owner', 'disposal_pending'), 2, 'nobody can delete another person''s notifications');
select throws_ok(
  format($f$select notify_user(%L, %L, 'disposal_pending', 'Fake', '', '/x', null)$f$, current_setting('test.org_a'), pg_temp.uid('owner')),
  '42501', null, 'the helper functions cannot be called from the app');

select pg_temp.act_as(pg_temp.uid('owner_b'));
select is((select count(*)::int from notifications), 0, 'another organization sees none of them');

-- ---------------------------------------------------------------------------
-- 3. Approve / reject: "waiting" messages archive themselves, the requester is told
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('owner'));
select review_disposal(current_setting('test.req1')::uuid, true, null);
select is(pg_temp.archived('admin', 'disposal_pending'), 1, 'after approval the waiting message is archived for every Administrator');
select is(pg_temp.inbox('manager', 'disposal_approved'), 1, 'the requester is told it was approved');
select is(pg_temp.inbox('owner', 'disposal_approved'), 0, 'the approver is not told about their own decision');

select review_disposal(current_setting('test.req2')::uuid, false, 'Repair it instead');
select is(pg_temp.inbox('admin', 'disposal_rejected'), 1, 'the requester is told it was rejected');
select pg_temp.act_as(null);  -- read the Administrator's message as the database owner
select ok((select body from notifications where user_id = pg_temp.uid('admin') and kind = 'disposal_rejected') like '%Repair it instead%',
  '... with the reason');

-- ---------------------------------------------------------------------------
-- 4. Completing archives the "approved" message; users archive / delete their own
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('manager'));
select complete_disposal(current_setting('test.req1')::uuid);
select is(pg_temp.archived('manager', 'disposal_approved'), 1, 'completing the disposal archives the "approved" message');

select lives_ok($$ update notifications set archived_at = null $$, 'users can move their notifications back to the inbox');
select lives_ok($$ delete from notifications $$, 'users can delete their own notifications');
select is((select count(*)::int from notifications), 0, '... and they are gone');

-- Removing a member removes their notifications (foreign key with cascade).
select pg_temp.act_as(null);
delete from organization_members where user_id = pg_temp.uid('admin') and organization_id = current_setting('test.org_a')::uuid;
select is((select count(*)::int from notifications where user_id = pg_temp.uid('admin')), 0,
  'a removed member''s notifications are deleted');

select * from finish();
rollback;
