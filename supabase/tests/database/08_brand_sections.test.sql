-- =============================================================================
-- Tests for brands.sections (which sections a brand belongs to).
-- Run with:  npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- See 01_tenancy_rls.test.sql: the one-company rule is lifted inside this transaction only.
drop index public.organizations_only_one;

select plan(6);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a8000000-0000-0000-0000-000000000001', 'p8.owner.a@test.com',   '{"full_name":"Owner A"}'),
  ('a8000000-0000-0000-0000-000000000002', 'p8.manager.a@test.com', '{"full_name":"Manager A"}'),
  ('a8000000-0000-0000-0000-000000000003', 'p8.viewer.a@test.com',  '{"full_name":"Viewer A"}');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

select pg_temp.act_as('a8000000-0000-0000-0000-000000000001');
select set_config('test.org_a', create_organization('Brand Sections A')::text, true);
reset role;
insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org_a')::uuid, 'a8000000-0000-0000-0000-000000000002', 'asset_manager'),
  (current_setting('test.org_a')::uuid, 'a8000000-0000-0000-0000-000000000003', 'viewer');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000002');  -- manager
insert into brands (organization_id, name) values (current_setting('test.org_a')::uuid, 'Dell');
select is((select sections::text from brands where name = 'Dell' and organization_id = current_setting('test.org_a')::uuid),
  '{it}', 'a new brand is in the IT section by default');

select lives_ok($$
  insert into brands (organization_id, name, sections)
  values (current_setting('test.org_a')::uuid, 'HP', '{it,office_equipment}')
$$, 'a brand can belong to several sections');

select lives_ok($$
  update brands set sections = '{vehicle}' where name = 'Dell' and organization_id = current_setting('test.org_a')::uuid
$$, 'a manager can change the sections of a brand');
select is((select sections::text from brands where name = 'Dell' and organization_id = current_setting('test.org_a')::uuid),
  '{vehicle}', 'the change is saved');

select throws_ok($$
  insert into brands (organization_id, name, sections) values (current_setting('test.org_a')::uuid, 'Empty', '{}')
$$, '23514', null, 'a brand needs at least one section');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000003');  -- viewer
update brands set sections = '{it}' where name = 'Dell' and organization_id = current_setting('test.org_a')::uuid;
select pg_temp.act_as('a8000000-0000-0000-0000-000000000002');
select is((select sections::text from brands where name = 'Dell' and organization_id = current_setting('test.org_a')::uuid),
  '{vehicle}', 'a viewer cannot change the sections of a brand');

select * from finish();
rollback;
