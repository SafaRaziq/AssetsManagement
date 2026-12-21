-- =============================================================================
-- Tests for maintenance photos (before / during / after a job).
-- Run with:  npm run db:test:remote      Everything is rolled back at the end.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- Two organizations inside this transaction (see 07_maintenance.test.sql).
drop index public.organizations_only_one;

select plan(22);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1500000-0000-0000-0000-000000000001', 'p15.admin.a@test.com',   '{"full_name":"Admin A"}'),
  ('a1500000-0000-0000-0000-000000000002', 'p15.ict.a@test.com',     '{"full_name":"ICT A"}'),
  ('a1500000-0000-0000-0000-000000000003', 'p15.staff.a@test.com',   '{"full_name":"Staff A"}'),
  ('a1500000-0000-0000-0000-000000000004', 'p15.staff2.a@test.com',  '{"full_name":"Staff Two A"}'),
  ('a1500000-0000-0000-0000-000000000005', 'p15.viewer.a@test.com',  '{"full_name":"Viewer A"}'),
  ('a1500000-0000-0000-0000-000000000006', 'p15.auditor.a@test.com', '{"full_name":"Auditor A"}'),
  ('b1500000-0000-0000-0000-000000000001', 'p15.admin.b@test.com',   '{"full_name":"Admin B"}');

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
    when 'admin'   then 'a1500000-0000-0000-0000-000000000001'::uuid
    when 'ict'     then 'a1500000-0000-0000-0000-000000000002'::uuid
    when 'staff'   then 'a1500000-0000-0000-0000-000000000003'::uuid
    when 'staff2'  then 'a1500000-0000-0000-0000-000000000004'::uuid
    when 'viewer'  then 'a1500000-0000-0000-0000-000000000005'::uuid
    when 'auditor' then 'a1500000-0000-0000-0000-000000000006'::uuid
    when 'admin_b' then 'b1500000-0000-0000-0000-000000000001'::uuid
  end
$$;
grant execute on function pg_temp.uid(text) to authenticated, anon;

-- The folder of a job: <org>/<asset>/maintenance/<job>/
create function pg_temp.folder(job uuid) returns text language sql security definer as $$
  select m.organization_id::text || '/' || m.asset_id::text || '/maintenance/' || m.id::text || '/'
  from public.maintenance_records m where m.id = job
$$;
grant execute on function pg_temp.folder(uuid) to authenticated, anon;

-- Number of photos of a job, counted as the database owner (not limited by RLS).
create function pg_temp.photos_of(job uuid) returns bigint language sql security definer as $$
  select count(*) from public.maintenance_photos where maintenance_id = job
$$;
grant execute on function pg_temp.photos_of(uuid) to authenticated, anon;

select pg_temp.act_as(pg_temp.uid('admin'));
select set_config('test.org_a', create_organization('Photos A')::text, true);
select pg_temp.act_as(pg_temp.uid('admin_b'));
select set_config('test.org_b', create_organization('Photos B')::text, true);
select pg_temp.act_as(null);

insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org_a')::uuid, pg_temp.uid('ict'),     'asset_manager'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('staff'),   'staff'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('staff2'),  'staff'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('viewer'),  'viewer'),
  (current_setting('test.org_a')::uuid, pg_temp.uid('auditor'), 'auditor');

insert into asset_categories (organization_id, name) values (current_setting('test.org_a')::uuid, 'Laptop');
insert into employees (organization_id, full_name, user_id)
  values (current_setting('test.org_a')::uuid, 'Staff A', pg_temp.uid('staff'));
insert into assets (organization_id, name, category_id) values
  (current_setting('test.org_a')::uuid, 'Photo laptop', (select id from asset_categories
    where name = 'Laptop' and organization_id = current_setting('test.org_a')::uuid)),
  (current_setting('test.org_a')::uuid, 'Other laptop', (select id from asset_categories
    where name = 'Laptop' and organization_id = current_setting('test.org_a')::uuid));
select set_config('test.asset', (select id::text from assets
  where name = 'Photo laptop' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.other', (select id::text from assets
  where name = 'Other laptop' and organization_id = current_setting('test.org_a')::uuid), true);

-- Staff A holds the laptop; an open job and a finished job on it.
select pg_temp.act_as(pg_temp.uid('admin'));
select relocate_asset(current_setting('test.asset')::uuid,
  (select id from employees where full_name = 'Staff A' and organization_id = current_setting('test.org_a')::uuid), null);
insert into maintenance_records (organization_id, asset_id, title)
  values (current_setting('test.org_a')::uuid, current_setting('test.asset')::uuid, 'Open job');
insert into maintenance_records (organization_id, asset_id, title, status, started_on, completed_on)
  values (current_setting('test.org_a')::uuid, current_setting('test.asset')::uuid, 'Done job', 'completed', '2026-12-01', '2026-12-02');
select set_config('test.open', (select id::text from maintenance_records
  where title = 'Open job' and organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.done', (select id::text from maintenance_records
  where title = 'Done job' and organization_id = current_setting('test.org_a')::uuid), true);

-- ---------------------------------------------------------------------------
-- Adding photos
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('ict'));
select lives_ok(format($$
  insert into maintenance_photos (organization_id, maintenance_id, stage, path)
  values (%L, %L, 'before', %L)
$$, current_setting('test.org_a'), current_setting('test.open'), pg_temp.folder(current_setting('test.open')::uuid) || 'before-1.jpg'),
  'an ICT Officer can add a "before" photo');
select is((select created_by from maintenance_photos where path like '%before-1.jpg'), pg_temp.uid('ict'),
  'created_by is filled in from the login');
select lives_ok(format($$
  insert into maintenance_photos (organization_id, maintenance_id, stage, path)
  values (%L, %L, 'after', %L)
$$, current_setting('test.org_a'), current_setting('test.done'), pg_temp.folder(current_setting('test.done')::uuid) || 'after-1.jpg'),
  'photos can still be added to a finished job (e.g. uploaded later)');

select throws_ok(format($$
  insert into maintenance_photos (organization_id, maintenance_id, stage, path)
  values (%L, %L, 'during', %L)
$$, current_setting('test.org_a'), current_setting('test.open'),
    current_setting('test.org_a') || '/' || current_setting('test.other') || '/maintenance/' || current_setting('test.open') || '/x.jpg'),
  '23514', null, 'a photo path in another asset''s folder is refused');
select throws_ok(format($$
  insert into maintenance_photos (organization_id, maintenance_id, stage, path)
  values (%L, %L, 'during', %L)
$$, current_setting('test.org_a'), current_setting('test.open'), current_setting('test.org_a') || '/somewhere/else.jpg'),
  '23514', null, 'a photo path outside the job folder is refused');
select throws_ok(format($$
  insert into maintenance_photos (organization_id, maintenance_id, stage, path, created_by)
  values (%L, %L, 'during', %L, %L)
$$, current_setting('test.org_a'), current_setting('test.open'), pg_temp.folder(current_setting('test.open')::uuid) || 'x.jpg', pg_temp.uid('admin')),
  '42501', null, 'created_by cannot be chosen by the client');

-- 10 per stage at most (1 "before" exists: add 9 more, then the 11th fails).
select lives_ok(format($$
  insert into maintenance_photos (organization_id, maintenance_id, stage, path)
  select %L, %L, 'before', %L || 'b-' || n || '.jpg' from generate_series(2, 10) n
$$, current_setting('test.org_a'), current_setting('test.open'), pg_temp.folder(current_setting('test.open')::uuid)),
  'up to 10 photos per stage');
select throws_ok(format($$
  insert into maintenance_photos (organization_id, maintenance_id, stage, path)
  values (%L, %L, 'before', %L)
$$, current_setting('test.org_a'), current_setting('test.open'), pg_temp.folder(current_setting('test.open')::uuid) || 'b-11.jpg'),
  '23514', null, 'the 11th photo of one stage is refused');

-- Roles that may not add photos.
select pg_temp.act_as(pg_temp.uid('viewer'));
select throws_ok(format($$
  insert into maintenance_photos (organization_id, maintenance_id, stage, path)
  values (%L, %L, 'during', %L)
$$, current_setting('test.org_a'), current_setting('test.open'), pg_temp.folder(current_setting('test.open')::uuid) || 'v.jpg'),
  '42501', null, 'Management / Viewer cannot add photos');
select pg_temp.act_as(pg_temp.uid('staff'));
select throws_ok(format($$
  insert into maintenance_photos (organization_id, maintenance_id, stage, path)
  values (%L, %L, 'during', %L)
$$, current_setting('test.org_a'), current_setting('test.open'), pg_temp.folder(current_setting('test.open')::uuid) || 's.jpg'),
  '42501', null, 'Staff cannot add photos, even of the asset they hold');

-- ---------------------------------------------------------------------------
-- Seeing photos
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('auditor'));
select is((select count(*) from maintenance_photos), 11::bigint, 'the Auditor sees all photos (evidence)');
select pg_temp.act_as(pg_temp.uid('viewer'));
select is((select count(*) from maintenance_photos), 11::bigint, 'Management / Viewer sees all photos');
select pg_temp.act_as(pg_temp.uid('staff'));
select is((select count(*) from maintenance_photos), 11::bigint, 'Staff see the photos of jobs on the asset they hold');
select pg_temp.act_as(pg_temp.uid('staff2'));
select is((select count(*) from maintenance_photos), 0::bigint, 'other Staff see no photos');
select pg_temp.act_as(pg_temp.uid('admin_b'));
select is((select count(*) from maintenance_photos), 0::bigint, 'another company sees no photos');

-- ---------------------------------------------------------------------------
-- Moving and deleting
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.uid('ict'));
update maintenance_photos set stage = 'during' where path like '%b-10.jpg';
select is((select stage::text from maintenance_photos where path like '%b-10.jpg'), 'during',
  'an ICT Officer can move a photo to another stage');

delete from maintenance_photos where path like '%b-9.jpg';
select is(pg_temp.photos_of(current_setting('test.open')::uuid), 9::bigint,
  'an ICT Officer can delete a photo of an open job');
delete from maintenance_photos where maintenance_id = current_setting('test.done')::uuid;
select is(pg_temp.photos_of(current_setting('test.done')::uuid), 1::bigint,
  'an ICT Officer cannot delete photos of a finished job (evidence)');
select is(maintenance_file_deletable(pg_temp.folder(current_setting('test.done')::uuid) || 'after-1.jpg'), false,
  '... nor its file in storage');
select is(maintenance_file_deletable(pg_temp.folder(current_setting('test.open')::uuid) || 'b-2.jpg'), true,
  'the file of an open job may be deleted by an ICT Officer');

select pg_temp.act_as(pg_temp.uid('admin'));
select is(maintenance_file_deletable(pg_temp.folder(current_setting('test.done')::uuid) || 'after-1.jpg'), true,
  'an Administrator may delete the file of a finished job');
delete from maintenance_photos where maintenance_id = current_setting('test.done')::uuid;
select is(pg_temp.photos_of(current_setting('test.done')::uuid), 0::bigint,
  'an Administrator can delete photos of a finished job');

select * from finish();
rollback;
