-- =============================================================================
-- Tests for the read-only roles: viewer (Management) and auditor.
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- These tests use TWO organizations to prove that one can never see the other's
-- data (the RLS rules still protect every table). The one-company rule is lifted
-- only inside this transaction; it comes back at the ROLLBACK below.
-- The one-company rule itself is tested in 06_single_company.test.sql.
drop index public.organizations_only_one;

select plan(16);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a5000000-0000-0000-0000-000000000001', 'p5.owner.a@test.com',   '{"full_name":"Owner A"}'),
  ('a5000000-0000-0000-0000-000000000002', 'p5.viewer.a@test.com',  '{"full_name":"Viewer A"}'),
  ('a5000000-0000-0000-0000-000000000003', 'p5.auditor.a@test.com', '{"full_name":"Auditor A"}'),
  ('b5000000-0000-0000-0000-000000000001', 'p5.owner.b@test.com',   '{"full_name":"Owner B"}');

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

select pg_temp.act_as('a5000000-0000-0000-0000-000000000001');
select set_config('test.org_a', create_organization('Phase Five A')::text, true);
select pg_temp.act_as('b5000000-0000-0000-0000-000000000001');
select set_config('test.org_b', create_organization('Phase Five B')::text, true);
select pg_temp.act_as(null);

insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org_a')::uuid, 'a5000000-0000-0000-0000-000000000002', 'viewer'),
  (current_setting('test.org_a')::uuid, 'a5000000-0000-0000-0000-000000000003', 'auditor');

-- Data in org A (one asset held by an employee, with one relocation) and org B.
insert into asset_categories (organization_id, name) values
  (current_setting('test.org_a')::uuid, 'Laptop'), (current_setting('test.org_b')::uuid, 'Laptop');
insert into employees (organization_id, full_name) values (current_setting('test.org_a')::uuid, 'Holder A');
insert into assets (organization_id, name, category_id, purchase_cost) values
  (current_setting('test.org_a')::uuid, 'A Laptop',
   (select id from asset_categories where organization_id = current_setting('test.org_a')::uuid), 1200),
  (current_setting('test.org_b')::uuid, 'B Laptop',
   (select id from asset_categories where organization_id = current_setting('test.org_b')::uuid), 900);
select set_config('test.asset', (select id::text from assets where name = 'A Laptop'), true);
select set_config('test.emp', (select id::text from employees where full_name = 'Holder A'), true);

select pg_temp.act_as('a5000000-0000-0000-0000-000000000001');  -- owner relocates (writes history)
select relocate_asset(current_setting('test.asset')::uuid, current_setting('test.emp')::uuid, null);

-- ---------------------------------------------------------------------------
-- Viewer (Management): sees the register, not the history, changes nothing
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a5000000-0000-0000-0000-000000000002');
select is((select count(*)::int from assets), 1, 'viewer sees all assets of their organization (not other tenants)');
select is((select count(*)::int from employees), 1, 'viewer sees employees (to know who holds what)');
select is((select count(*)::int from asset_categories), 1, 'viewer sees master data');
select is((select count(*)::int from asset_movements), 0, 'viewer does not see relocation history');

select throws_ok($$
  insert into assets (organization_id, name, category_id)
  values (current_setting('test.org_a')::uuid, 'X', (select id from asset_categories limit 1))
$$, '42501', null, 'viewer cannot create assets');
update assets set name = 'Changed' where id = current_setting('test.asset')::uuid;
select is((select name from assets where id = current_setting('test.asset')::uuid), 'A Laptop', 'viewer cannot edit assets');
delete from assets where id = current_setting('test.asset')::uuid;
select is((select count(*)::int from assets), 1, 'viewer cannot delete assets');
select throws_ok($$ select relocate_asset(current_setting('test.asset')::uuid, null, null) $$,
  '42501', null, 'viewer cannot relocate assets');
select throws_ok($$ insert into employees (organization_id, full_name) values (current_setting('test.org_a')::uuid, 'Y') $$,
  '42501', null, 'viewer cannot add employees');
select throws_ok($$ insert into departments (organization_id, name) values (current_setting('test.org_a')::uuid, 'Y') $$,
  '42501', null, 'viewer cannot change master data');

-- ---------------------------------------------------------------------------
-- Auditor: like viewer, plus the relocation history
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a5000000-0000-0000-0000-000000000003');
select is((select count(*)::int from assets), 1, 'auditor sees all assets of their organization');
select is((select count(*)::int from asset_movements), 1, 'auditor sees the relocation history');
select is((select purchase_cost from assets where id = current_setting('test.asset')::uuid), 1200::numeric,
  'auditor can read procurement columns');
update assets set name = 'Changed' where id = current_setting('test.asset')::uuid;
select is((select name from assets where id = current_setting('test.asset')::uuid), 'A Laptop', 'auditor cannot edit assets');
select throws_ok($$ select relocate_asset(current_setting('test.asset')::uuid, null, null) $$,
  '42501', null, 'auditor cannot relocate assets');
select throws_ok($$
  insert into invitations (organization_id, email, role, invited_by)
  values (current_setting('test.org_a')::uuid, 'x@test.com', 'staff', 'a5000000-0000-0000-0000-000000000003')
$$, '42501', null, 'auditor cannot invite users');

select * from finish();
rollback;
