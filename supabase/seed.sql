-- =============================================================================
-- Demo seed data (runs automatically on `npm run db:reset`, LOCAL ONLY).
-- Every demo user's password is:  Password123!
--
--   owner@example.com    Owner          Demo Corporation
--   admin@example.com    Admin          Demo Corporation
--   manager@example.com  Asset Manager  Demo Corporation
--   staff@example.com    Staff          Demo Corporation
--   other@example.com    Owner          Northwind Logistics (a second tenant,
--                                       used to demonstrate data isolation)
--
-- More data (departments, assets, ...) is added to this file in later phases.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Users (auth.users + auth.identities). The profile rows are created by our
-- on_auth_user_created trigger.
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('Password123!', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}',
  jsonb_build_object('full_name', u.full_name), now(), now(),
  '', '', '', ''
from (values
  ('d0000000-0000-0000-0000-000000000001'::uuid, 'owner@example.com',   'Olivia Owner'),
  ('d0000000-0000-0000-0000-000000000002'::uuid, 'admin@example.com',   'Adam Admin'),
  ('d0000000-0000-0000-0000-000000000003'::uuid, 'manager@example.com', 'Maya Manager'),
  ('d0000000-0000-0000-0000-000000000004'::uuid, 'staff@example.com',   'Sam Staff'),
  ('e0000000-0000-0000-0000-000000000001'::uuid, 'other@example.com',   'Nora Northwind')
) as u (id, email, full_name);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users u
where u.email like '%@example.com';

-- ---------------------------------------------------------------------------
-- Organizations and memberships
-- ---------------------------------------------------------------------------
insert into public.organizations (id, name, slug, asset_tag_prefix, currency, created_by) values
  ('0d000000-0000-0000-0000-000000000001', 'Demo Corporation',    'demo-corporation',    'AST', 'MYR',
   'd0000000-0000-0000-0000-000000000001'),
  ('0e000000-0000-0000-0000-000000000001', 'Northwind Logistics', 'northwind-logistics', 'NWL', 'MYR',
   'e0000000-0000-0000-0000-000000000001');

insert into public.organization_members (organization_id, user_id, role, job_title) values
  ('0d000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'owner',         'Managing Director'),
  ('0d000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'admin',         'Operations Manager'),
  ('0d000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000003', 'asset_manager', 'Asset Officer'),
  ('0d000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000004', 'staff',         'Sales Executive'),
  ('0e000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'owner',         'Founder');

-- A pending invitation, so the Members page has something to show.
insert into public.invitations (organization_id, email, role, invited_by, token) values
  ('0d000000-0000-0000-0000-000000000001', 'new.hire@example.com', 'staff',
   'd0000000-0000-0000-0000-000000000002', 'demo-invite-token-new-hire');
