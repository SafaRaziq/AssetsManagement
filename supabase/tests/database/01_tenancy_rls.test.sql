-- =============================================================================
-- RLS tests for Phase 1 (organizations, members, invitations, profiles).
-- Run with:  npm run db:test   (= supabase test db)
--
-- How it works: everything runs inside one transaction that is rolled back at
-- the end, so the database is left unchanged. To "log in" as a user we switch
-- to the `authenticated` role and set the JWT claims that auth.uid() reads.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- These tests use TWO organizations to prove that one can never see the other's
-- data (the RLS rules still protect every table). The one-company rule is lifted
-- only inside this transaction; it comes back at the ROLLBACK below.
-- The one-company rule itself is tested in 06_single_company.test.sql.
drop index public.organizations_only_one;

select plan(36);

-- ---------------------------------------------------------------------------
-- Test users. Org A: two admins (the first created the org), asset manager, staff. Org B: admin.
-- "newbie" belongs to no organization yet (will accept an invite).
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'owner.a@test.com',   '{"full_name":"Owner A"}'),
  ('a0000000-0000-0000-0000-000000000002', 'admin.a@test.com',   '{"full_name":"Admin A"}'),
  ('a0000000-0000-0000-0000-000000000003', 'manager.a@test.com', '{"full_name":"Manager A"}'),
  ('a0000000-0000-0000-0000-000000000004', 'staff.a@test.com',   '{"full_name":"Staff A"}'),
  ('b0000000-0000-0000-0000-000000000001', 'owner.b@test.com',   '{"full_name":"Owner B"}'),
  ('c0000000-0000-0000-0000-000000000001', 'Newbie@Test.com',    '{"full_name":"Newbie"}');

select is(
  (select count(*) from profiles where id::text like 'a0000000%'), 4::bigint,
  'sign-up trigger creates a profile for every new auth user'
);

-- Impersonation helper: act as a given user (null = back to superuser).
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

-- ---------------------------------------------------------------------------
-- Onboarding
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select set_config('test.org_a', create_organization('Acme Trading Sdn Bhd')::text, true);
select pg_temp.act_as('b0000000-0000-0000-0000-000000000001');
select set_config('test.org_b', create_organization('Beta Logistics')::text, true);
select pg_temp.act_as(null);

select is(
  (select role::text from organization_members
    where organization_id = current_setting('test.org_a')::uuid
      and user_id = 'a0000000-0000-0000-0000-000000000001'),
  'admin', 'create_organization makes the caller an Administrator'
);
select is(
  (select slug from organizations where id = current_setting('test.org_a')::uuid),
  'acme-trading-sdn-bhd', 'create_organization builds a URL-friendly slug'
);

-- Add the other Org A members directly (as superuser) for the tests.
insert into organization_members (organization_id, user_id, role) values
  (current_setting('test.org_a')::uuid, 'a0000000-0000-0000-0000-000000000002', 'admin'),
  (current_setting('test.org_a')::uuid, 'a0000000-0000-0000-0000-000000000003', 'asset_manager'),
  (current_setting('test.org_a')::uuid, 'a0000000-0000-0000-0000-000000000004', 'staff');

-- ---------------------------------------------------------------------------
-- Tenant isolation (the most important rule)
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000004');  -- staff A
select is((select count(*) from organizations), 1::bigint, 'staff A sees only their own organization');
select is((select count(*) from organizations where id = current_setting('test.org_b')::uuid), 0::bigint,
  'staff A cannot see organization B');
select is((select count(*) from organization_members where organization_id = current_setting('test.org_b')::uuid),
  0::bigint, 'staff A cannot see members of organization B');
select is((select count(*) from profiles), 4::bigint, 'staff A sees profiles of co-members only');
select is((select count(*) from profiles where email = 'owner.b@test.com'), 0::bigint,
  'staff A cannot see profile of a user in another organization');

select pg_temp.act_as('b0000000-0000-0000-0000-000000000001');  -- admin B
select is((select count(*) from organizations), 1::bigint, 'admin B sees only organization B');
select is((select count(*) from organization_members), 1::bigint, 'admin B sees only their own membership');

select pg_temp.act_as('c0000000-0000-0000-0000-000000000001');  -- newbie, no org
select is((select count(*) from organizations), 0::bigint, 'a user without membership sees no organizations');
select is((select count(*) from profiles), 1::bigint, 'a user without membership sees only their own profile');

-- ---------------------------------------------------------------------------
-- Direct writes that must be impossible
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000004');  -- staff A
select throws_ok(
  $$ insert into organizations (name, slug) values ('Hack', 'hack') $$,
  '42501', null, 'nobody can insert organizations directly (only via create_organization)'
);
select throws_ok(
  format($$ insert into organization_members (organization_id, user_id, role)
            values (%L, 'a0000000-0000-0000-0000-000000000004', 'admin') $$, current_setting('test.org_b')),
  '42501', null, 'nobody can add themselves to an organization directly'
);
select throws_ok(
  $$ update organizations set next_asset_number = 999 $$,
  '42501', null, 'the asset tag counter cannot be changed by clients (column privilege)'
);
select is_empty(
  $$ update organizations set name = 'Renamed by staff' returning id $$,
  'staff cannot update organization settings'
);

-- ---------------------------------------------------------------------------
-- Invitations
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');  -- admin A
select lives_ok(
  format($$ insert into invitations (organization_id, email, role, invited_by)
            values (%L, 'newbie@test.com', 'staff', 'a0000000-0000-0000-0000-000000000002') $$,
         current_setting('test.org_a')),
  'admin can invite a staff member'
);
select throws_ok(
  format($$ insert into invitations (organization_id, email, role, invited_by)
            values (%L, 'boss@test.com', 'owner', 'a0000000-0000-0000-0000-000000000002') $$,
         current_setting('test.org_a')),
  '23514', null, 'the old owner role can no longer be given in an invitation'
);

-- Remember the token (read as superuser) for the tests below.
select pg_temp.act_as(null);
select set_config('test.token', (select token from invitations where email = 'newbie@test.com'), true);

select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');  -- manager A
select throws_ok(
  format($$ insert into invitations (organization_id, email, role, invited_by)
            values (%L, 'x@test.com', 'staff', 'a0000000-0000-0000-0000-000000000003') $$,
         current_setting('test.org_a')),
  '42501', null, 'asset manager cannot invite users'
);
select is((select count(*) from invitations), 0::bigint, 'asset manager cannot read invitations');

select pg_temp.act_as('b0000000-0000-0000-0000-000000000001');  -- admin B
select throws_ok(
  format($$ insert into invitations (organization_id, email, role, invited_by)
            values (%L, 'spy@test.com', 'admin', 'b0000000-0000-0000-0000-000000000001') $$,
         current_setting('test.org_a')),
  '42501', null, 'admin of org B cannot create invitations for org A'
);
select is((select count(*) from invitations), 0::bigint, 'admin of org B cannot read org A invitations');
select throws_ok(
  format('select accept_invitation(%L)', current_setting('test.token')),
  'P0001', 'This invitation was sent to a different e-mail address',
  'an invitation cannot be accepted by a different user'
);

-- Anonymous visitors can preview an invitation only if they know the token.
select pg_temp.act_as(null);
set local role anon;
select is((select organization_name from get_invitation(current_setting('test.token'))),
  'Acme Trading Sdn Bhd', 'invite page can preview an invitation by its token');
select throws_ok($$ select * from organizations $$, '42501', null, 'anonymous users cannot read organizations');
reset role;

select pg_temp.act_as('c0000000-0000-0000-0000-000000000001');  -- newbie
select is(accept_invitation(current_setting('test.token')), current_setting('test.org_a')::uuid,
  'invited user (e-mail matches, case-insensitive) can accept');
select is((select count(*) from organizations), 1::bigint, 'after accepting, the new member sees the organization');
select throws_ok(format('select accept_invitation(%L)', current_setting('test.token')),
  'P0001', null, 'an invitation cannot be used twice');

-- ---------------------------------------------------------------------------
-- Role changes
-- ---------------------------------------------------------------------------
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');  -- admin A
select isnt_empty(
  $$ update organization_members set job_title = 'Director'
     where user_id = 'a0000000-0000-0000-0000-000000000001' returning id $$,
  'an Administrator can manage another Administrator (no Owner any more)'
);
select throws_ok(
  $$ update organization_members set role = 'owner'
     where user_id = 'a0000000-0000-0000-0000-000000000004' $$,
  '23514', null, 'nobody can be given the old owner role'
);
select isnt_empty(
  $$ update organization_members set role = 'asset_manager'
     where user_id = 'a0000000-0000-0000-0000-000000000004' returning id $$,
  'admin can change a staff member''s role'
);

select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');  -- first admin A
select isnt_empty(
  $$ update organization_members set role = 'staff'
     where user_id = 'a0000000-0000-0000-0000-000000000002' returning id $$,
  'an Administrator can demote another Administrator'
);
select throws_ok(
  $$ update organization_members set role = 'staff'
     where user_id = 'a0000000-0000-0000-0000-000000000001' $$,
  'P0001', 'The company must keep at least one active Administrator',
  'the last Administrator cannot demote themselves'
);

-- Suspended members lose access immediately.
select pg_temp.act_as(null);
update organization_members set status = 'suspended'
  where user_id = 'a0000000-0000-0000-0000-000000000003';
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
select is((select count(*) from organizations), 0::bigint, 'a suspended member cannot see the organization');

-- Deleting an organization: only an Administrator (cascade passes the "last Administrator" rule).
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');  -- demoted to staff above
select is_empty($$ delete from organizations returning id $$, 'a non-Administrator cannot delete the organization');
select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select isnt_empty($$ delete from organizations returning id $$, 'an Administrator can delete the organization (cascade)');

select * from finish();
rollback;
