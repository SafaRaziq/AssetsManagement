-- =============================================================================
-- Tests for the 2026-12-15 features:
--   messages from Administrators, role change requests, "register my staff
--   record", and brand logos (column + private Storage bucket).
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- Two organizations to prove isolation (the one-company rule comes back at ROLLBACK).
drop index public.organizations_only_one;

select plan(42);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1200000-0000-0000-0000-000000000001', 'p12.owner.a@test.com',   '{"full_name":"Owner A"}'),
  ('a1200000-0000-0000-0000-000000000002', 'p12.admin.a@test.com',   '{"full_name":"Admin A"}'),
  ('a1200000-0000-0000-0000-000000000003', 'p12.manager.a@test.com', '{"full_name":"ICT Officer A"}'),
  ('a1200000-0000-0000-0000-000000000004', 'p12.staff.a@test.com',   '{"full_name":"Staff A"}'),
  ('a1200000-0000-0000-0000-000000000005', 'p12.viewer.a@test.com',  '{"full_name":"Viewer A"}'),
  ('a1200000-0000-0000-0000-000000000006', 'p12.auditor.a@test.com', '{"full_name":"Auditor A"}'),
  ('b1200000-0000-0000-0000-000000000001', 'p12.owner.b@test.com',   '{"full_name":"Owner B"}');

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
    when 'owner'   then 'a1200000-0000-0000-0000-000000000001'::uuid
    when 'admin'   then 'a1200000-0000-0000-0000-000000000002'::uuid
    when 'manager' then 'a1200000-0000-0000-0000-000000000003'::uuid
    when 'staff'   then 'a1200000-0000-0000-0000-000000000004'::uuid
    when 'viewer'  then 'a1200000-0000-0000-0000-000000000005'::uuid
    when 'auditor' then 'a1200000-0000-0000-0000-000000000006'::uuid
    when 'owner_b' then 'b1200000-0000-0000-0000-000000000001'::uuid
  end
$$;
grant execute on function pg_temp.uid(text) to authenticated, anon;

-- Read as the database owner (not limited by RLS).
create function pg_temp.inbox(who text, k text) returns int language sql security definer as $$
  select count(*)::int from public.notifications
  where user_id = pg_temp.uid(who) and kind::text = k and archived_at is null
$$;
create function pg_temp.role_of(who text) returns text language sql security definer as $$
  select role::text from public.organization_members
  where user_id = pg_temp.uid(who) and organization_id = current_setting('test.org_a')::uuid
$$;
create function pg_temp.role_request(who text) returns public.role_requests language sql security definer as $$
  select * from public.role_requests where user_id = pg_temp.uid(who) order by created_at desc limit 1
$$;
create function pg_temp.employee_of(who text) returns public.employees language sql security definer as $$
  select * from public.employees where user_id = pg_temp.uid(who)
$$;
grant execute on function pg_temp.inbox(text, text) to authenticated, anon;
grant execute on function pg_temp.role_of(text) to authenticated, anon;
grant execute on function pg_temp.role_request(text) to authenticated, anon;
grant execute on function pg_temp.employee_of(text) to authenticated, anon;

select pg_temp.act_as(pg_temp.uid('owner'));
select set_config('test.org_a', create_organization('Phase Twelve A')::text, true);
select pg_temp.act_as(pg_temp.uid('owner_b'));
select set_config('test.org_b', create_organization('Phase Twelve B')::text, true);
select pg_temp.act_as(null);

insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org_a')::uuid, pg_temp.uid('admin'),   'admin'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('manager'), 'asset_manager'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('staff'),   'staff'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('viewer'),  'viewer'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('auditor'), 'auditor');

-- Master data: a department + location in each org, one inactive department in A,
-- Staff A's employee record, and a brand in A.
insert into departments (organization_id, name, is_active) values
  (current_setting('test.org_a')::uuid, 'P12 Finance', true),
  (current_setting('test.org_a')::uuid, 'P12 Closed',  false),
  (current_setting('test.org_b')::uuid, 'P12 Finance', true);
insert into locations (organization_id, name) values
  (current_setting('test.org_a')::uuid, 'P12 HQ'),
  (current_setting('test.org_b')::uuid, 'P12 HQ');
select set_config('test.dept_a', (select id::text from departments
  where name = 'P12 Finance' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.dept_closed', (select id::text from departments
  where name = 'P12 Closed' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.dept_b', (select id::text from departments
  where name = 'P12 Finance' and organization_id = current_setting('test.org_b')::uuid), true);
select set_config('test.loc_a', (select id::text from locations
  where name = 'P12 HQ' and organization_id = current_setting('test.org_a')::uuid), true);
insert into employees (organization_id, full_name, user_id)
  values (current_setting('test.org_a')::uuid, 'Staff A', pg_temp.uid('staff'));
insert into brands (organization_id, name) values (current_setting('test.org_a')::uuid, 'P12 Dell');
select set_config('test.brand', (select id::text from brands
  where name = 'P12 Dell' and organization_id = current_setting('test.org_a')::uuid), true);

-- ---------------------------------------------------------------------------
-- 1. Messages from Administrators
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('staff'));
select throws_ok($$ select send_message('Hi', 'Hello') $$, '42501', null, 'Staff cannot send messages');
select pg_temp.act_as(pg_temp.uid('manager'));
select throws_ok($$ select send_message('Hi', 'Hello') $$, '42501', null, 'ICT Officers cannot send messages');

select pg_temp.act_as(pg_temp.uid('admin'));
select is(send_message('Audit on Friday', 'Bring your laptop.'), 5,
  'a message to everyone reaches the 5 other members of the company');
select is(pg_temp.inbox('admin', 'message'), 0, 'the sender gets no copy');
select is(pg_temp.inbox('owner_b', 'message'), 0, 'another company gets nothing');
select is(send_message('Staff only', 'Hello staff', null, 'staff'), 1, 'a message to one role reaches only that role');
select is(send_message('Just you', 'Hello viewer', pg_temp.uid('viewer')), 1, 'a message to one person reaches one person');
select is(pg_temp.inbox('staff', 'message'), 2, 'Staff A got the message to everyone and the one to Staff');
select throws_ok($$ select send_message('  ', 'Hello') $$, 'P0001', null, 'an empty subject is refused');
select throws_ok($$ select send_message('Hi', 'Hello', pg_temp.uid('owner_b')) $$, 'P0001',
  'Nobody matches these recipients', 'you cannot write to someone of another company');

select pg_temp.act_as(pg_temp.uid('staff'));
select ok((select body from notifications where kind = 'message' and title = 'Staff only') like '%From Admin A',
  'the message says who sent it');

-- ---------------------------------------------------------------------------
-- 2. Role change requests
-- ---------------------------------------------------------------------------
select lives_ok($$ select request_role('asset_manager', 'I look after the laptops now') $$,
  'Staff can ask for another role');
select throws_ok($$ select request_role('auditor') $$, 'P0001',
  'You already have a request waiting for approval', 'only one open request at a time');
select throws_ok($$ insert into role_requests (organization_id, user_id, role_before, requested_role)
  values (current_setting('test.org_a')::uuid, pg_temp.uid('staff'), 'staff', 'admin') $$,
  '42501', null, 'requests cannot be written directly');
select is(pg_temp.inbox('owner', 'role_request') + pg_temp.inbox('admin', 'role_request'), 2,
  'both Administrators are told about the request');
select is(pg_temp.inbox('manager', 'role_request'), 0, 'ICT Officers are not told');

select pg_temp.act_as(pg_temp.uid('viewer'));
select is((select count(*)::int from role_requests), 0, 'members cannot see other people''s requests');
select throws_ok($$ select request_role('owner') $$, 'P0001', null, 'nobody can ask for the owner role');
select throws_ok($$ select request_role('viewer') $$, 'P0001', 'You already have this role',
  'asking for your own role is refused');
select throws_ok(format('select decide_role_request(%L, true)', (pg_temp.role_request('staff')).id),
  'P0001', 'Role request not found', 'members cannot decide requests');

select pg_temp.act_as(pg_temp.uid('owner'));
select throws_ok($$ select request_role('staff') $$, 'P0001', null, 'Administrators do not use requests');
select is((select count(*)::int from role_requests), 1, 'an Administrator sees the request');

select pg_temp.act_as(pg_temp.uid('owner_b'));
select throws_ok(format('select decide_role_request(%L, true)', (pg_temp.role_request('staff')).id),
  'P0001', 'Role request not found', 'another company''s owner cannot decide it');

select pg_temp.act_as(pg_temp.uid('admin'));
select lives_ok(format('select decide_role_request(%L, true)', (pg_temp.role_request('staff')).id),
  'an Administrator approves the request');
select is(pg_temp.role_of('staff'), 'asset_manager', 'approving changes the role');
select is(pg_temp.inbox('owner', 'role_request'), 0, 'the request notification is archived once decided');
select is(pg_temp.inbox('staff', 'role_request_decided'), 1, 'the member is told the answer');
select throws_ok(format('select decide_role_request(%L, false)', (pg_temp.role_request('staff')).id),
  'P0001', 'This request was already approved', 'a request is decided only once');

select pg_temp.act_as(pg_temp.uid('viewer'));
select request_role('auditor');
select pg_temp.act_as(pg_temp.uid('admin'));
select decide_role_request((pg_temp.role_request('viewer')).id, false, 'Not needed for now');
select is(pg_temp.role_of('viewer'), 'viewer', 'declining keeps the role');
select is((pg_temp.role_request('viewer')).decision_note, 'Not needed for now', 'the reason for declining is kept');

-- ---------------------------------------------------------------------------
-- 3. Register my own staff record
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('viewer'));
select throws_ok(format('select register_my_employee(%L, %L, %L, %L)', 'Viewer A', 'Manager',
  current_setting('test.dept_b'), current_setting('test.loc_a')),
  'P0001', 'Choose your department', 'a department of another company is refused');
select throws_ok(format('select register_my_employee(%L, %L, %L, %L)', 'Viewer A', 'Manager',
  current_setting('test.dept_closed'), current_setting('test.loc_a')),
  'P0001', 'Choose your department', 'an inactive department is refused');
select lives_ok(format('select register_my_employee(%L, %L, %L, %L, %L)', 'Viewer A', 'Manager',
  current_setting('test.dept_a'), current_setting('test.loc_a'), '012-3456789'),
  'a member without a staff record registers one');
select is((pg_temp.employee_of('viewer')).email, 'p12.viewer.a@test.com', 'the record has the login e-mail');
select is((pg_temp.employee_of('viewer')).job_title, 'Manager', 'the record has the job title');
select throws_ok(format('select register_my_employee(%L, %L, %L, %L)', 'Again', 'Manager',
  current_setting('test.dept_a'), current_setting('test.loc_a')),
  'P0001', 'You already have a staff record', 'only one staff record per login');
select is(pg_temp.inbox('manager', 'employee_registered') + pg_temp.inbox('owner', 'employee_registered'), 2,
  'ICT Officers and Administrators are told about the new record');

-- ---------------------------------------------------------------------------
-- 4. Brand logos
-- ---------------------------------------------------------------------------
select pg_temp.act_as(null);
select is((select public from storage.buckets where id = 'brand-logos'), false, 'the brand-logos bucket is private');

select pg_temp.act_as(pg_temp.uid('manager'));
select lives_ok(format($$ insert into storage.objects (bucket_id, name)
  values ('brand-logos', %L) $$, current_setting('test.org_a') || '/' || current_setting('test.brand') || '/logo.png'),
  'an ICT Officer can upload a logo into a brand folder');

select pg_temp.act_as(pg_temp.uid('auditor'));
select throws_ok(format($$ insert into storage.objects (bucket_id, name)
  values ('brand-logos', %L) $$, current_setting('test.org_a') || '/' || current_setting('test.brand') || '/x.png'),
  '42501', null, 'read-only roles cannot upload logos');
select is((select count(*)::int from storage.objects
           where bucket_id = 'brand-logos' and name like current_setting('test.org_a') || '/%'), 1,
  'members of the company can see the logo');

select pg_temp.act_as(pg_temp.uid('owner_b'));
select is((select count(*)::int from storage.objects
           where bucket_id = 'brand-logos' and name like current_setting('test.org_a') || '/%'), 0,
  'another company cannot see the logo');

select * from finish();
rollback;
