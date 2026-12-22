-- =============================================================================
-- Tests for the small preview photos (2026-12-22):
--   photo_thumb_path() and who may read the preview of a borrowed photo.
-- Run with: npm run db:test:remote
-- Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
drop index public.organizations_only_one;

select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1900000-0000-0000-0000-000000000001', 'p19.admin@test.com',   '{"full_name":"Admin"}'),
  ('a1900000-0000-0000-0000-000000000002', 'p19.staff@test.com',   '{"full_name":"Holder"}'),
  ('a1900000-0000-0000-0000-000000000003', 'p19.staff2@test.com',  '{"full_name":"Other Staff"}'),
  ('b1900000-0000-0000-0000-000000000001', 'p19.admin.b@test.com', '{"full_name":"Admin B"}');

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

-- 1. The preview path (same rule as thumbPathOf() in lib/photo-thumbs.ts).
select is(photo_thumb_path('org/asset/photo-123.jpg'), 'org/asset/photo-123.thumb.webp',
  'the preview of photo-123.jpg is photo-123.thumb.webp');
select is(photo_thumb_path('org/asset/photo-123.webp'), 'org/asset/photo-123.thumb.webp',
  'a WebP photo gets the same kind of name');
select is(photo_thumb_path('org/asset.v2/photo'), 'org/asset.v2/photo.thumb.webp',
  'a dot in a folder name is not taken as the extension');

-- 2. Set-up: company A with two laptops of the same model. Only the spare one
--    has a photo; the one held by Staff borrows it.
select pg_temp.act_as('a1900000-0000-0000-0000-000000000001');
select set_config('test.org', create_organization('Preview Test A')::text, true);
select pg_temp.act_as('b1900000-0000-0000-0000-000000000001');
select create_organization('Preview Test B');
select pg_temp.act_as(null);

insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org')::uuid, 'a1900000-0000-0000-0000-000000000002', 'staff'),
  (current_setting('test.org')::uuid, 'a1900000-0000-0000-0000-000000000003', 'staff');
insert into employees (organization_id, full_name, staff_no, user_id)
  values (current_setting('test.org')::uuid, 'Holder', 'EMP-919', 'a1900000-0000-0000-0000-000000000002');
insert into asset_categories (organization_id, name) values (current_setting('test.org')::uuid, 'P19 Laptop');
insert into brands (organization_id, name) values (current_setting('test.org')::uuid, 'P19 Dell');
insert into models (organization_id, brand_id, name)
  select current_setting('test.org')::uuid, id, 'P19 Latitude' from brands
  where name = 'P19 Dell' and organization_id = current_setting('test.org')::uuid;
insert into assets (organization_id, name, category_id, brand_id, model_id, photo_path)
  select current_setting('test.org')::uuid, n, c.id, m.brand_id, m.id, p
  from (values ('P19 spare laptop', 'org/spare/photo-1.jpg'), ('P19 held laptop', null)) v(n, p)
  cross join (select id from asset_categories where name = 'P19 Laptop'
              and organization_id = current_setting('test.org')::uuid) c
  cross join (select id, brand_id from models where name = 'P19 Latitude'
              and organization_id = current_setting('test.org')::uuid) m;
-- The held laptop goes to the Holder (relocate_asset is the only way to set a holder).
select pg_temp.act_as('a1900000-0000-0000-0000-000000000001');
select relocate_asset(
  (select id from assets where name = 'P19 held laptop' and organization_id = current_setting('test.org')::uuid),
  (select id from employees where staff_no = 'EMP-919' and organization_id = current_setting('test.org')::uuid),
  null);

-- 3. The holder may read the borrowed photo AND its preview, nothing else.
select pg_temp.act_as('a1900000-0000-0000-0000-000000000002');
select ok(is_visible_display_photo('org/spare/photo-1.jpg'), 'the holder may read the borrowed photo');
select ok(is_visible_display_photo('org/spare/photo-1.thumb.webp'), 'and its small preview');
select ok(not is_visible_display_photo('org/spare/photo-2.thumb.webp'), 'but not the preview of another photo');

select pg_temp.act_as('a1900000-0000-0000-0000-000000000003');
select ok(not is_visible_display_photo('org/spare/photo-1.thumb.webp'),
  'another staff member (holds nothing of that model) may not');
select pg_temp.act_as('b1900000-0000-0000-0000-000000000001');
select ok(not is_visible_display_photo('org/spare/photo-1.thumb.webp'), 'another company may not');

select * from finish();
rollback;
