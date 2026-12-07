-- =============================================================================
-- Asset sections, brands & models, employees, old/company tag
--
--   1. Every category belongs to a SECTION: IT, Company vehicles, Machinery,
--      Furniture, Office equipment. The menu has one list per section.
--   2. Brands and their models are master data. An asset's model must belong
--      to the asset's brand (composite foreign key).
--   3. Employees: the people who hold assets. Most of them never log in, so
--      they are not organization members. An employee CAN be linked to a login
--      (user_id); then that person sees their own assets as Staff.
--   4. assets.old_tag: the company's own / previous tag (e.g. ISB/FA/CP/2026/004-1).
--      The automatic tag (AST-00001) stays the unique key.
--   5. The holder of an asset is now an EMPLOYEE (assigned_employee_id)
--      instead of a login account (assigned_to).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Sections
-- -----------------------------------------------------------------------------
create type public.asset_section as enum ('it', 'vehicle', 'machinery', 'furniture', 'office_equipment');

alter table public.asset_categories
  add column section public.asset_section not null default 'it';
create index asset_categories_org_section_idx on public.asset_categories (organization_id, section);
comment on column public.asset_categories.section is 'Menu section the category belongs to (IT, vehicles, ...).';

grant insert (section), update (section) on public.asset_categories to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Brands and models
-- -----------------------------------------------------------------------------
create table public.brands (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  name             text not null check (char_length(btrim(name)) between 1 and 100),
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (organization_id, id)
);
create unique index brands_org_name_key on public.brands (organization_id, lower(name));
comment on table public.brands is 'Manufacturers (Dell, HP, Toyota, ...).';

create table public.models (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  brand_id         uuid not null,
  name             text not null check (char_length(btrim(name)) between 1 and 100),
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (organization_id, id),
  -- Lets assets check "this model belongs to this brand" with one foreign key.
  unique (organization_id, brand_id, id),
  -- Deleting a brand deletes its models (unless assets still use them).
  foreign key (organization_id, brand_id) references public.brands (organization_id, id) on delete cascade
);
create unique index models_brand_name_key on public.models (brand_id, lower(name));
comment on table public.models is 'Models of a brand (Dell → Latitude 3430, ...).';

-- -----------------------------------------------------------------------------
-- 3. Employees
-- -----------------------------------------------------------------------------
create table public.employees (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  full_name        text not null check (char_length(btrim(full_name)) between 1 and 200),
  staff_no         text check (staff_no is null or char_length(staff_no) <= 50),
  email            text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone            text check (phone is null or char_length(phone) <= 50),
  job_title        text check (job_title is null or char_length(job_title) <= 100),
  department_id    uuid,
  location_id      uuid,
  -- Optional link to a login account (a member of the same organization).
  user_id          uuid,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, department_id) references public.departments (organization_id, id),
  foreign key (organization_id, location_id) references public.locations (organization_id, id),
  -- If the login leaves the organization, the employee record stays, unlinked.
  foreign key (organization_id, user_id)
    references public.organization_members (organization_id, user_id)
    on delete set null (user_id)
);
create unique index employees_org_staff_no_key on public.employees (organization_id, lower(staff_no)) where staff_no is not null;
-- One login can be linked to at most one employee record per organization.
create unique index employees_org_user_key on public.employees (organization_id, user_id) where user_id is not null;
create index employees_org_name_idx on public.employees (organization_id, lower(full_name));
comment on table public.employees is 'People who can hold assets. Linking a login (user_id) is optional.';

-- -----------------------------------------------------------------------------
-- 4. Assets: brand, model, old tag, holder = employee
-- -----------------------------------------------------------------------------
-- The old holder column (a login account) and the rules using it go away.
-- (No real assignments existed yet: assignment arrives with this change.)
drop policy "assets: managers see all, staff see their own" on public.assets;
alter table public.assets
  drop constraint assets_in_use_needs_holder,
  drop constraint assets_holder_not_available,
  drop column assigned_to;

alter table public.assets
  add column old_tag text check (old_tag is null or char_length(old_tag) <= 100),
  add column brand_id uuid,
  add column model_id uuid,
  -- Current holder. Only relocate_asset() changes it (no column privilege).
  add column assigned_employee_id uuid,
  add foreign key (organization_id, brand_id) references public.brands (organization_id, id),
  -- The model must belong to the asset's brand AND organization.
  add foreign key (organization_id, brand_id, model_id) references public.models (organization_id, brand_id, id),
  add foreign key (organization_id, assigned_employee_id) references public.employees (organization_id, id),
  -- A model needs a brand (otherwise the foreign key above would not be checked).
  add constraint assets_model_needs_brand check (model_id is null or brand_id is not null),
  add constraint assets_in_use_needs_holder check (status <> 'in_use' or assigned_employee_id is not null),
  add constraint assets_holder_not_available check (assigned_employee_id is null or status <> 'available');

comment on column public.assets.old_tag is 'The company''s own or previous tag, e.g. ISB/FA/CP/2026/004-1 (not unique).';

create index assets_org_employee_idx on public.assets (organization_id, assigned_employee_id);
create index assets_org_brand_model_idx on public.assets (organization_id, brand_id, model_id);
create index assets_old_tag_trgm_idx on public.assets using gin (old_tag extensions.gin_trgm_ops);

grant insert (old_tag, brand_id, model_id), update (old_tag, brand_id, model_id) on public.assets to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Helper: is this employee record linked to ME (an active member)?
--    SECURITY DEFINER so the assets policy can use it without needing to read
--    the employees table under the caller's own RLS.
-- -----------------------------------------------------------------------------
create or replace function public.is_my_employee(p_employee_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.employees e
    join public.organization_members m
      on m.organization_id = e.organization_id and m.user_id = e.user_id and m.status = 'active'
    where e.id = p_employee_id
      and e.user_id = (select auth.uid())
  );
$$;
revoke execute on function public.is_my_employee(uuid) from public, anon;
grant execute on function public.is_my_employee(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Triggers
-- -----------------------------------------------------------------------------
create trigger set_updated_at before update on public.brands
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.models
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.employees
  for each row execute function public.set_updated_at();
create trigger prevent_org_change before update on public.brands
  for each row execute function public.prevent_org_change();
create trigger prevent_org_change before update on public.models
  for each row execute function public.prevent_org_change();
create trigger prevent_org_change before update on public.employees
  for each row execute function public.prevent_org_change();

-- -----------------------------------------------------------------------------
-- 7. Privileges (first gate)
-- -----------------------------------------------------------------------------
revoke all on public.brands, public.models, public.employees from anon, authenticated;

grant select, delete on public.brands to authenticated;
grant insert (organization_id, name, is_active) on public.brands to authenticated;
grant update (name, is_active) on public.brands to authenticated;

-- brand_id of a model cannot change (assets point to the pair brand+model).
grant select, delete on public.models to authenticated;
grant insert (organization_id, brand_id, name, is_active) on public.models to authenticated;
grant update (name, is_active) on public.models to authenticated;

grant select, delete on public.employees to authenticated;
grant insert (organization_id, full_name, staff_no, email, phone, job_title, department_id, location_id, user_id, is_active)
  on public.employees to authenticated;
grant update (full_name, staff_no, email, phone, job_title, department_id, location_id, user_id, is_active)
  on public.employees to authenticated;

-- -----------------------------------------------------------------------------
-- 8. Row Level Security (second gate)
-- -----------------------------------------------------------------------------
alter table public.brands enable row level security;
alter table public.models enable row level security;
alter table public.employees enable row level security;

-- Assets: managers see all; staff see assets held by the employee record linked to them.
create policy "assets: managers see all, staff see their own"
  on public.assets for select to authenticated
  using (
    public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[])
    or public.is_my_employee(assigned_employee_id)
  );

-- Brands / models: like other master data (read: members, write: managers).
create policy "brands: members can read" on public.brands for select to authenticated
  using (public.is_org_member(organization_id));
create policy "brands: managers can create" on public.brands for insert to authenticated
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
create policy "brands: managers can update" on public.brands for update to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]))
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
create policy "brands: managers can delete" on public.brands for delete to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));

create policy "models: members can read" on public.models for select to authenticated
  using (public.is_org_member(organization_id));
create policy "models: managers can create" on public.models for insert to authenticated
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
create policy "models: managers can update" on public.models for update to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]))
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
create policy "models: managers can delete" on public.models for delete to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));

-- Employees: personal data, so staff only see their OWN record.
create policy "employees: managers see all, staff see themselves" on public.employees for select to authenticated
  using (
    public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[])
    or (user_id = (select auth.uid()) and public.is_org_member(organization_id))
  );
create policy "employees: managers can create" on public.employees for insert to authenticated
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
create policy "employees: managers can update" on public.employees for update to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]))
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
create policy "employees: managers can delete" on public.employees for delete to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
