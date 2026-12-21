-- =============================================================================
-- Tests for asset_request_form(): who may read the undertaking form.
-- Run with: npm run db:test:remote
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
drop index public.organizations_only_one;

select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1700000-0000-0000-0000-000000000001', 'p17.admin@test.com',   '{"full_name":"Admin"}'),
  ('a1700000-0000-0000-0000-000000000002', 'p17.ict@test.com',     '{"full_name":"ICT"}'),
  ('a1700000-0000-0000-0000-000000000003', 'p17.staff@test.com',   '{"full_name":"Staff Requester"}'),
  ('a1700000-0000-0000-0000-000000000004', 'p17.staff2@test.com',  '{"full_name":"Other Staff"}'),
  ('a1700000-0000-0000-0000-000000000005', 'p17.viewer@test.com',  '{"full_name":"Viewer"}'),
  ('b1700000-0000-0000-0000-000000000001', 'p17.admin.b@test.com', '{"full_name":"Admin B"}');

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

select pg_temp.act_as('a1700000-0000-0000-0000-000000000001');
select set_config('test.org', create_organization('Form Test A')::text, true);
select pg_temp.act_as('b1700000-0000-0000-0000-000000000001');
select create_organization('Form Test B');
select pg_temp.act_as(null);

insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org')::uuid, 'a1700000-0000-0000-0000-000000000002', 'asset_manager'),
  (current_setting('test.org')::uuid, 'a1700000-0000-0000-0000-000000000003', 'staff'),
  (current_setting('test.org')::uuid, 'a1700000-0000-0000-0000-000000000004', 'staff'),
  (current_setting('test.org')::uuid, 'a1700000-0000-0000-0000-000000000005', 'viewer');
insert into departments (organization_id, name) values (current_setting('test.org')::uuid, 'P17 Finance');
insert into employees (organization_id, full_name, staff_no, job_title, user_id, department_id)
  values (current_setting('test.org')::uuid, 'Staff Requester', 'EMP-917', 'Clerk', 'a1700000-0000-0000-0000-000000000003',
          (select id from departments where name = 'P17 Finance' and organization_id = current_setting('test.org')::uuid));
insert into asset_categories (organization_id, name) values (current_setting('test.org')::uuid, 'P17 Laptop');
insert into assets (organization_id, name, category_id, serial_number, purchase_cost, requestable)
  values (current_setting('test.org')::uuid, 'P17 laptop',
          (select id from asset_categories where name = 'P17 Laptop' and organization_id = current_setting('test.org')::uuid),
          'SN-917', 4000, true);
-- The request itself (made directly: this file only tests who may READ the form).
insert into asset_requests (organization_id, asset_id, requested_by, employee_id, reason)
  values (current_setting('test.org')::uuid,
          (select id from assets where name = 'P17 laptop' and organization_id = current_setting('test.org')::uuid),
          'a1700000-0000-0000-0000-000000000003',
          (select id from employees where staff_no = 'EMP-917' and organization_id = current_setting('test.org')::uuid),
          'New joiner');
select set_config('test.req', (select r.id::text from asset_requests r join assets a on a.id = r.asset_id
  where a.name = 'P17 laptop' and a.organization_id = current_setting('test.org')::uuid), true);

select pg_temp.act_as('a1700000-0000-0000-0000-000000000003');
select is((select count(*) from asset_request_form(current_setting('test.req')::uuid)), 1::bigint,
  'the requester can read their own form');
select is((select employee_name || ' / ' || staff_no || ' / ' || department || ' / ' || serial_number
           from asset_request_form(current_setting('test.req')::uuid)),
  'Staff Requester / EMP-917 / P17 Finance / SN-917', 'the form has the employee, department and serial number');
select is((select company_name from asset_request_form(current_setting('test.req')::uuid)), 'Form Test A',
  'the form has the company name');

select pg_temp.act_as('a1700000-0000-0000-0000-000000000002');
select is((select count(*) from asset_request_form(current_setting('test.req')::uuid)), 1::bigint,
  'an ICT Officer can read it (they check and sign it)');
select pg_temp.act_as('a1700000-0000-0000-0000-000000000001');
select is((select count(*) from asset_request_form(current_setting('test.req')::uuid)), 1::bigint,
  'an Administrator can read it');

select pg_temp.act_as('a1700000-0000-0000-0000-000000000004');
select is((select count(*) from asset_request_form(current_setting('test.req')::uuid)), 0::bigint,
  'another staff member cannot');
select pg_temp.act_as('a1700000-0000-0000-0000-000000000005');
select is((select count(*) from asset_request_form(current_setting('test.req')::uuid)), 0::bigint,
  'Management / Viewer cannot');
select pg_temp.act_as('b1700000-0000-0000-0000-000000000001');
select is((select count(*) from asset_request_form(current_setting('test.req')::uuid)), 0::bigint,
  'another company cannot');

select * from finish();
rollback;
