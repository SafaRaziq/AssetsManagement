-- =============================================================================
-- Tests for move_brand_folder() (2026-12-23): "Rename" No brand / "Delete" a
-- brand folder in the asset sections = move the assets of one category to
-- another brand (models move with them).
-- Run with: npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
drop index public.organizations_only_one;

select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a2000000-0000-0000-0000-000000000001', 'p20.admin@test.com',   '{"full_name":"Admin"}'),
  ('a2000000-0000-0000-0000-000000000002', 'p20.ict@test.com',     '{"full_name":"ICT"}'),
  ('a2000000-0000-0000-0000-000000000003', 'p20.viewer@test.com',  '{"full_name":"Viewer"}'),
  ('b2000000-0000-0000-0000-000000000001', 'p20.admin.b@test.com', '{"full_name":"Admin B"}');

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

-- Set-up: company A, categories Laptop (IT) and Desktop (IT).
--   Laptop: 2 without a brand, 2 "P20 Dell" (model Latitude), 1 "P20 Dell" without model.
--   Desktop: 1 "P20 Dell" (must NOT move when the Laptop folder moves).
select pg_temp.act_as('a2000000-0000-0000-0000-000000000001');
select set_config('test.org', create_organization('Folder Test A')::text, true);
select pg_temp.act_as('b2000000-0000-0000-0000-000000000001');
select create_organization('Folder Test B');
select pg_temp.act_as(null);
insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org')::uuid, 'a2000000-0000-0000-0000-000000000002', 'asset_manager'),
  (current_setting('test.org')::uuid, 'a2000000-0000-0000-0000-000000000003', 'viewer');
insert into asset_categories (organization_id, name, section) values
  (current_setting('test.org')::uuid, 'P20 Laptop', 'it'),
  (current_setting('test.org')::uuid, 'P20 Desktop', 'it');
insert into brands (organization_id, name, sections) values (current_setting('test.org')::uuid, 'P20 Dell', '{it}');
insert into models (organization_id, brand_id, name)
  select current_setting('test.org')::uuid, id, 'Latitude' from brands
  where name = 'P20 Dell' and organization_id = current_setting('test.org')::uuid;

create function pg_temp.cat(n text) returns uuid language sql as $$
  select id from public.asset_categories where name = n and organization_id = current_setting('test.org')::uuid $$;
create function pg_temp.brand(n text) returns uuid language sql as $$
  select id from public.brands where name = n and organization_id = current_setting('test.org')::uuid $$;
create function pg_temp.model() returns uuid language sql as $$
  select id from public.models where brand_id = pg_temp.brand('P20 Dell') and name = 'Latitude' $$;

insert into assets (organization_id, name, category_id, brand_id, model_id) values
  (current_setting('test.org')::uuid, 'P20 no brand 1', pg_temp.cat('P20 Laptop'), null, null),
  (current_setting('test.org')::uuid, 'P20 no brand 2', pg_temp.cat('P20 Laptop'), null, null),
  (current_setting('test.org')::uuid, 'P20 dell 1', pg_temp.cat('P20 Laptop'), pg_temp.brand('P20 Dell'), pg_temp.model()),
  (current_setting('test.org')::uuid, 'P20 dell 2', pg_temp.cat('P20 Laptop'), pg_temp.brand('P20 Dell'), pg_temp.model()),
  (current_setting('test.org')::uuid, 'P20 dell 3', pg_temp.cat('P20 Laptop'), pg_temp.brand('P20 Dell'), null),
  (current_setting('test.org')::uuid, 'P20 desktop', pg_temp.cat('P20 Desktop'), pg_temp.brand('P20 Dell'), pg_temp.model());

create function pg_temp.count_brand(cat text, brand text) returns int language sql security definer as $$
  select count(*)::int from public.assets
  where category_id = pg_temp.cat(cat) and brand_id is not distinct from pg_temp.brand(brand) $$;

-- 1. Who may do it.
select pg_temp.act_as('a2000000-0000-0000-0000-000000000003');
select throws_ok(format('select move_brand_folder(%L, null, %L)', pg_temp.cat('P20 Laptop'), 'Acer'),
  'P0001', 'Only Administrators and ICT Officers can change folders', 'a viewer cannot');
select pg_temp.act_as('b2000000-0000-0000-0000-000000000001');
-- (it cannot even see the category, so the error is "Category not found")
select pg_temp.act_as(null);
select set_config('test.laptop', pg_temp.cat('P20 Laptop')::text, true);
select pg_temp.act_as('b2000000-0000-0000-0000-000000000001');
select throws_ok(format('select move_brand_folder(%L, null, %L)', current_setting('test.laptop'), 'Acer'),
  'P0001', null, 'another company cannot');

-- 2. "Rename" No brand: the ICT Officer types a new brand.
select pg_temp.act_as('a2000000-0000-0000-0000-000000000002');
select throws_ok(format('select move_brand_folder(%L, null, %L)', pg_temp.cat('P20 Laptop'), '  '),
  'P0001', 'Type a brand name', 'a name is required');
select lives_ok(format('select move_brand_folder(%L, null, %L)', pg_temp.cat('P20 Laptop'), 'P20 Acer'),
  'an ICT Officer can give the No brand assets a new brand');
select pg_temp.act_as(null);
select is(pg_temp.count_brand('P20 Laptop', 'P20 Acer'), 2, 'both no-brand laptops are now P20 Acer');
select is((select count(*)::int from assets where category_id = pg_temp.cat('P20 Laptop') and brand_id is null), 0,
  'the No brand folder is empty');
select is((select sections from brands where id = pg_temp.brand('P20 Acer')), '{it}'::asset_section[],
  'the new brand is offered for IT assets');

-- 3. "Delete" the P20 Dell folder of Laptop: move to an existing brand, typed in another case.
select pg_temp.act_as('a2000000-0000-0000-0000-000000000001');
select lives_ok(format('select move_brand_folder(%L, %L, %L)', pg_temp.cat('P20 Laptop'), pg_temp.brand('P20 Dell'), 'p20 acer'),
  'an Administrator can move a folder to another brand (any upper/lower case)');
select pg_temp.act_as(null);
select is(pg_temp.count_brand('P20 Laptop', 'P20 Acer'), 5, 'all 5 laptops are P20 Acer now');
select is((select count(*)::int from assets a join models m on m.id = a.model_id
           where a.category_id = pg_temp.cat('P20 Laptop') and m.brand_id = pg_temp.brand('P20 Acer') and m.name = 'Latitude'),
  2, 'the model moved with them (Latitude under P20 Acer)');
select is(pg_temp.count_brand('P20 Desktop', 'P20 Dell'), 1, 'the Desktop category was not touched');
select is((select count(*)::int from brands where organization_id = current_setting('test.org')::uuid and lower(name) = 'p20 acer'),
  1, 'no duplicate brand was made');

select * from finish();
rollback;
