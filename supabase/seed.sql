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

-- ---------------------------------------------------------------------------
-- Phase 2: master data for Demo Corporation
-- (Northwind Logistics gets one category, to show tenants are separate.)
-- ---------------------------------------------------------------------------
insert into public.departments (organization_id, name, code, head_user_id) values
  ('0d000000-0000-0000-0000-000000000001', 'Management',      'MGT', 'd0000000-0000-0000-0000-000000000001'),
  ('0d000000-0000-0000-0000-000000000001', 'Operations',      'OPS', 'd0000000-0000-0000-0000-000000000002'),
  ('0d000000-0000-0000-0000-000000000001', 'Finance',         'FIN', null),
  ('0d000000-0000-0000-0000-000000000001', 'Sales',           'SAL', null),
  ('0d000000-0000-0000-0000-000000000001', 'IT',              'IT',  'd0000000-0000-0000-0000-000000000003');

-- Locations: two buildings, floors and rooms inside them (fixed ids so children can point to parents).
insert into public.locations (id, organization_id, parent_id, name, address) values
  ('10c00000-0000-0000-0000-000000000001', '0d000000-0000-0000-0000-000000000001', null,
   'Head Office', 'Level 10, Menara Demo, Jalan Ampang, 50450 Kuala Lumpur'),
  ('10c00000-0000-0000-0000-000000000002', '0d000000-0000-0000-0000-000000000001', '10c00000-0000-0000-0000-000000000001', 'Floor 1', null),
  ('10c00000-0000-0000-0000-000000000003', '0d000000-0000-0000-0000-000000000001', '10c00000-0000-0000-0000-000000000001', 'Floor 2', null),
  ('10c00000-0000-0000-0000-000000000004', '0d000000-0000-0000-0000-000000000001', '10c00000-0000-0000-0000-000000000002', 'Reception', null),
  ('10c00000-0000-0000-0000-000000000005', '0d000000-0000-0000-0000-000000000001', '10c00000-0000-0000-0000-000000000003', 'Server Room', null),
  ('10c00000-0000-0000-0000-000000000006', '0d000000-0000-0000-0000-000000000001', '10c00000-0000-0000-0000-000000000003', 'Meeting Room A', null),
  ('10c00000-0000-0000-0000-000000000007', '0d000000-0000-0000-0000-000000000001', null,
   'Shah Alam Warehouse', 'Lot 5, Seksyen 15, 40200 Shah Alam, Selangor'),
  ('10c00000-0000-0000-0000-000000000008', '0d000000-0000-0000-0000-000000000001', '10c00000-0000-0000-0000-000000000007', 'Workshop', null);

insert into public.asset_categories (id, organization_id, name, code, description, useful_life_months) values
  ('ca700000-0000-0000-0000-000000000001', '0d000000-0000-0000-0000-000000000001', 'Laptop',           'LAP', 'Notebook computers', 48),
  ('ca700000-0000-0000-0000-000000000002', '0d000000-0000-0000-0000-000000000001', 'Vehicle',          'VEH', 'Company cars, vans and trucks', 96),
  ('ca700000-0000-0000-0000-000000000003', '0d000000-0000-0000-0000-000000000001', 'Furniture',        'FUR', 'Desks, chairs, cabinets', 120),
  ('ca700000-0000-0000-0000-000000000004', '0d000000-0000-0000-0000-000000000001', 'Office Equipment', 'OFF', 'Printers, projectors, phones', 60),
  ('ca700000-0000-0000-0000-000000000005', '0d000000-0000-0000-0000-000000000001', 'Machinery',        'MAC', 'Workshop machines and tools', 120),
  ('ca700000-0000-0000-0000-000000000006', '0e000000-0000-0000-0000-000000000001', 'Truck',            'TRK', 'Delivery trucks', 120);

insert into public.custom_field_definitions
  (organization_id, category_id, field_key, label, field_type, options, is_required, sort_order) values
  ('0d000000-0000-0000-0000-000000000001', 'ca700000-0000-0000-0000-000000000001', 'os',              'Operating system', 'select', '["Windows","macOS","Linux"]', true, 1),
  ('0d000000-0000-0000-0000-000000000001', 'ca700000-0000-0000-0000-000000000001', 'ram_gb',          'RAM (GB)',         'number', null, false, 2),
  ('0d000000-0000-0000-0000-000000000001', 'ca700000-0000-0000-0000-000000000001', 'storage_gb',      'Storage (GB)',     'number', null, false, 3),
  ('0d000000-0000-0000-0000-000000000001', 'ca700000-0000-0000-0000-000000000002', 'plate_number',    'Plate number',     'text',   null, true,  1),
  ('0d000000-0000-0000-0000-000000000001', 'ca700000-0000-0000-0000-000000000002', 'road_tax_expiry', 'Road tax expiry',  'date',   null, true,  2),
  ('0d000000-0000-0000-0000-000000000001', 'ca700000-0000-0000-0000-000000000002', 'fuel_type',       'Fuel type',        'select', '["Petrol","Diesel","Electric","Hybrid"]', false, 3),
  ('0d000000-0000-0000-0000-000000000001', 'ca700000-0000-0000-0000-000000000003', 'material',        'Material',         'text',   null, false, 1),
  ('0d000000-0000-0000-0000-000000000001', 'ca700000-0000-0000-0000-000000000004', 'is_networked',    'Connected to network', 'boolean', null, false, 1),
  ('0d000000-0000-0000-0000-000000000001', 'ca700000-0000-0000-0000-000000000005', 'last_inspection', 'Last safety inspection', 'date', null, false, 1);

-- ---------------------------------------------------------------------------
-- Phase 3: demo assets for Demo Corporation (different types of assets).
-- The asset tags (AST-00001, ...) are created by the generate_asset_tag trigger.
-- Sam Staff holds one laptop and one car, so staff@example.com sees 2 assets.
-- (Phase 4 will record these hand-outs in the assignment history.)
-- ---------------------------------------------------------------------------
insert into public.assets
  (organization_id, name, category_id, department_id, location_id, status, assigned_to,
   purchase_date, purchase_cost, supplier, warranty_expiry, serial_number, custom_fields, notes)
select '0d000000-0000-0000-0000-000000000001', a.name, a.category_id::uuid,
       (select id from public.departments d
         where d.organization_id = '0d000000-0000-0000-0000-000000000001' and d.code = a.dept),
       a.location_id::uuid, a.status::public.asset_status, a.assigned_to::uuid,
       a.purchase_date::date, a.cost, a.supplier, a.warranty::date, a.serial, a.custom::jsonb, a.notes
from (values
  ('Dell Latitude 5440',      'ca700000-0000-0000-0000-000000000001', 'SAL', '10c00000-0000-0000-0000-000000000002', 'in_use',
   'd0000000-0000-0000-0000-000000000004', '2025-02-10', 4299.00, 'Dell Malaysia', '2028-02-10', 'DL5440-8XK21',
   '{"os":"Windows","ram_gb":16,"storage_gb":512}', null),
  ('MacBook Pro 14"',         'ca700000-0000-0000-0000-000000000001', 'IT',  '10c00000-0000-0000-0000-000000000005', 'available',
   null, '2024-08-01', 8999.00, 'Machines Sdn Bhd', '2025-08-01', 'C02XK1MBP14',
   '{"os":"macOS","ram_gb":32,"storage_gb":1024}', 'Warranty expired; spare for IT team.'),
  ('Lenovo ThinkPad T14',     'ca700000-0000-0000-0000-000000000001', 'FIN', '10c00000-0000-0000-0000-000000000003', 'under_maintenance',
   null, '2023-05-20', 3850.00, 'Lenovo', '2026-05-20', 'PF3T14Z9',
   '{"os":"Linux","ram_gb":16}', 'Keyboard replacement.'),
  ('Toyota Hilux 2.4',        'ca700000-0000-0000-0000-000000000002', 'OPS', '10c00000-0000-0000-0000-000000000007', 'available',
   null, '2022-11-15', 128000.00, 'UMW Toyota', '2027-11-15', 'MR0HA3CD100123456',
   '{"plate_number":"WXY 1234","road_tax_expiry":"2027-03-01","fuel_type":"Diesel"}', null),
  ('Proton X50',              'ca700000-0000-0000-0000-000000000002', 'SAL', '10c00000-0000-0000-0000-000000000007', 'in_use',
   'd0000000-0000-0000-0000-000000000004', '2024-03-02', 113000.00, 'Proton Edar', '2029-03-02', 'PL1X50AB0001',
   '{"plate_number":"VKB 5678","road_tax_expiry":"2026-12-31","fuel_type":"Petrol"}', null),
  ('Executive desk',          'ca700000-0000-0000-0000-000000000003', 'MGT', '10c00000-0000-0000-0000-000000000001', 'available',
   null, '2021-01-05', 2100.00, 'Office Plus', null, null,
   '{"material":"Oak veneer"}', null),
  ('Meeting table (8 seats)', 'ca700000-0000-0000-0000-000000000003', null,  '10c00000-0000-0000-0000-000000000006', 'available',
   null, '2021-01-05', 3400.00, 'Office Plus', null, null,
   '{"material":"Laminate"}', null),
  ('HP LaserJet Pro M404',    'ca700000-0000-0000-0000-000000000004', 'OPS', '10c00000-0000-0000-0000-000000000004', 'available',
   null, '2023-09-12', 1350.00, 'HP', '2026-09-12', 'VNB3K12345',
   '{"is_networked":true}', null),
  ('Epson projector EB-X51',  'ca700000-0000-0000-0000-000000000004', null,  '10c00000-0000-0000-0000-000000000006', 'lost',
   null, '2022-06-30', 2450.00, 'Epson', '2024-06-30', 'X51EP998877',
   '{"is_networked":false}', 'Missing since the 2026 town hall.'),
  ('Bosch pillar drill',      'ca700000-0000-0000-0000-000000000005', 'OPS', '10c00000-0000-0000-0000-000000000008', 'available',
   null, '2020-04-18', 5600.00, 'Bosch Tools', '2023-04-18', 'BPD-2020-0042',
   '{"last_inspection":"2026-10-01"}', null)
) as a(name, category_id, dept, location_id, status, assigned_to, purchase_date, cost, supplier, warranty, serial, custom, notes);

insert into public.assets (organization_id, name, category_id, status, custom_fields)
values ('0e000000-0000-0000-0000-000000000001', 'Isuzu NPR delivery truck',
        'ca700000-0000-0000-0000-000000000006', 'available', '{}');
