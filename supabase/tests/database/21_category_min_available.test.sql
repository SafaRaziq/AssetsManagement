-- Low stock alert: asset_categories.min_available (migration 20261223130000).
-- Run with: npm run db:test:remote. Everything is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(6);

select has_column('public', 'asset_categories', 'min_available', 'categories have a "minimum available"');
select col_is_null('public', 'asset_categories', 'min_available', 'it is optional (empty = no alert)');

-- A category to try it on (inside this test transaction only).
insert into public.asset_categories (organization_id, name, section)
select id, 'ZZ Min test', 'it' from public.organizations limit 1;

select lives_ok(
  $$ update public.asset_categories set min_available = 5 where name = 'ZZ Min test' and organization_id = (select id from public.organizations limit 1) $$,
  'a minimum of 5 is accepted');
select throws_ok(
  $$ update public.asset_categories set min_available = -1 where name = 'ZZ Min test' and organization_id = (select id from public.organizations limit 1) $$,
  '23514', null, 'a negative minimum is refused');
select lives_ok(
  $$ update public.asset_categories set min_available = null where name = 'ZZ Min test' and organization_id = (select id from public.organizations limit 1) $$,
  'the minimum can be emptied again');

-- The app (role "authenticated") may write the column; RLS still decides which rows.
select ok(
  has_column_privilege('authenticated', 'public.asset_categories', 'min_available', 'UPDATE'),
  'logged-in users have UPDATE on the column (RLS limits it to Admin / ICT Officer)');

select * from finish();
rollback;
