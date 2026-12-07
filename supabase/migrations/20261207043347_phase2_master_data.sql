-- =============================================================================
-- Phase 2: master data
--   departments, locations (Building → Floor → Room), asset_categories,
--   custom_field_definitions (extra fields per category)
--
-- Security model (same as Phase 1, see docs/DATABASE_DESIGN.md §6):
--   - every member of an organization can READ its master data
--   - Owner, Admin and Asset Manager can CREATE / UPDATE / DELETE it
--   - nobody can see or touch another organization's rows
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Enumerated type
-- -----------------------------------------------------------------------------
create type public.custom_field_type as enum ('text', 'number', 'date', 'boolean', 'select');

-- -----------------------------------------------------------------------------
-- 2. Tables
--    Every table has unique (organization_id, id) so that child tables (and the
--    assets table in Phase 3) can use COMPOSITE foreign keys
--    (organization_id, x_id): a row can then never point to another tenant's row.
-- -----------------------------------------------------------------------------

-- 2.1 departments --------------------------------------------------------------
create table public.departments (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  name             text not null check (char_length(btrim(name)) between 1 and 100),
  code             text check (code is null or code ~ '^[A-Z0-9_-]{1,20}$'),
  -- Head of department: must be a member of the SAME organization (composite FK).
  -- If that person leaves the organization, the head is simply cleared.
  head_user_id     uuid,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, head_user_id)
    references public.organization_members (organization_id, user_id)
    on delete set null (head_user_id)
);
-- Names are unique per organization, ignoring upper/lower case.
create unique index departments_org_name_key on public.departments (organization_id, lower(name));
create unique index departments_org_code_key on public.departments (organization_id, code) where code is not null;
comment on table public.departments is 'Departments of an organization (Finance, IT, ...).';

-- 2.2 locations (a tree: a location can sit inside another location) ------------
create table public.locations (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  parent_id        uuid,
  name             text not null check (char_length(btrim(name)) between 1 and 100),
  address          text check (address is null or char_length(address) <= 500),
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (organization_id, id),
  -- The parent must belong to the same organization. A location that still has
  -- children cannot be deleted (delete or move the children first).
  foreign key (organization_id, parent_id)
    references public.locations (organization_id, id)
    on delete restrict,
  check (parent_id is null or parent_id <> id)
);
-- Same name allowed in different places (e.g. "Floor 1" in two buildings),
-- but not twice under the same parent. NULLS NOT DISTINCT: two top-level
-- locations (parent_id null) with the same name also clash.
create unique index locations_org_parent_name_key
  on public.locations (organization_id, parent_id, lower(name)) nulls not distinct;
create index locations_parent_idx on public.locations (organization_id, parent_id);
comment on table public.locations is 'Places where assets are kept, as a tree (Building → Floor → Room).';

-- 2.3 asset_categories ---------------------------------------------------------
create table public.asset_categories (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete cascade,
  name                text not null check (char_length(btrim(name)) between 1 and 100),
  code                text check (code is null or code ~ '^[A-Z0-9_-]{1,20}$'),
  description         text check (description is null or char_length(description) <= 500),
  useful_life_months  integer check (useful_life_months is null or useful_life_months between 1 and 1200),
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (organization_id, id)
);
create unique index asset_categories_org_name_key on public.asset_categories (organization_id, lower(name));
create unique index asset_categories_org_code_key on public.asset_categories (organization_id, code) where code is not null;
comment on table public.asset_categories is 'Kinds of assets (Laptop, Vehicle, Furniture, ...).';

-- 2.4 custom_field_definitions -------------------------------------------------
-- Extra fields per category. The VALUES are stored later (Phase 3) in
-- assets.custom_fields (JSONB), e.g. {"plate_number": "WXY 1234"}.
create table public.custom_field_definitions (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  category_id      uuid not null,
  -- Machine name used as the JSON key: lowercase, digits, underscore.
  field_key        text not null check (field_key ~ '^[a-z][a-z0-9_]{0,49}$'),
  label            text not null check (char_length(btrim(label)) between 1 and 100),
  field_type       public.custom_field_type not null,
  -- Only for "select" fields: the list of choices, e.g. ["Windows","macOS","Linux"].
  options          jsonb,
  is_required      boolean not null default false,
  sort_order       integer not null default 0,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (organization_id, id),
  unique (category_id, field_key),
  -- Deleting a category deletes its field definitions.
  foreign key (organization_id, category_id)
    references public.asset_categories (organization_id, id)
    on delete cascade,
  -- "select" fields need a non-empty array of choices; other types have none.
  check (
    (field_type = 'select' and jsonb_typeof(options) = 'array' and jsonb_array_length(options) > 0)
    or (field_type <> 'select' and options is null)
  )
);
create index custom_field_definitions_category_idx
  on public.custom_field_definitions (organization_id, category_id, sort_order);
comment on table public.custom_field_definitions is 'Extra fields an asset of a category can have (e.g. Vehicle: plate number).';

-- -----------------------------------------------------------------------------
-- 3. Triggers
-- -----------------------------------------------------------------------------
create trigger set_updated_at before update on public.departments
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.locations
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.asset_categories
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.custom_field_definitions
  for each row execute function public.set_updated_at();

create trigger prevent_org_change before update on public.departments
  for each row execute function public.prevent_org_change();
create trigger prevent_org_change before update on public.locations
  for each row execute function public.prevent_org_change();
create trigger prevent_org_change before update on public.asset_categories
  for each row execute function public.prevent_org_change();
create trigger prevent_org_change before update on public.custom_field_definitions
  for each row execute function public.prevent_org_change();

-- 3.1 A location cannot be placed inside itself or inside one of its own
--     children (that would make a loop: Room → Floor → Room → ...).
create or replace function public.prevent_location_cycle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is null then
    return new;
  end if;

  -- Walk up from the new parent to the top; if we meet this location, it's a loop.
  if exists (
    with recursive ancestors as (
      select l.id, l.parent_id
      from public.locations l
      where l.id = new.parent_id
      union all
      select l.id, l.parent_id
      from public.locations l
      join ancestors a on l.id = a.parent_id
    )
    select 1 from ancestors where id = new.id
  ) then
    raise exception 'A location cannot be placed inside itself or one of its sub-locations';
  end if;

  return new;
end;
$$;

create trigger prevent_location_cycle before insert or update of parent_id on public.locations
  for each row execute function public.prevent_location_cycle();

revoke execute on function public.prevent_location_cycle() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. Table privileges (first gate) — RLS policies are the second gate.
--    Only the columns a user is meant to fill in / change are granted.
--    On custom fields, category_id, field_key and field_type cannot be changed
--    after creation (existing asset values depend on them).
-- -----------------------------------------------------------------------------
revoke all on public.departments, public.locations, public.asset_categories,
  public.custom_field_definitions from anon, authenticated;

grant select, delete on public.departments to authenticated;
grant insert (organization_id, name, code, head_user_id, is_active) on public.departments to authenticated;
grant update (name, code, head_user_id, is_active) on public.departments to authenticated;

grant select, delete on public.locations to authenticated;
grant insert (organization_id, parent_id, name, address, is_active) on public.locations to authenticated;
grant update (parent_id, name, address, is_active) on public.locations to authenticated;

grant select, delete on public.asset_categories to authenticated;
grant insert (organization_id, name, code, description, useful_life_months, is_active)
  on public.asset_categories to authenticated;
grant update (name, code, description, useful_life_months, is_active)
  on public.asset_categories to authenticated;

grant select, delete on public.custom_field_definitions to authenticated;
grant insert (organization_id, category_id, field_key, label, field_type, options, is_required, sort_order, is_active)
  on public.custom_field_definitions to authenticated;
grant update (label, options, is_required, sort_order, is_active)
  on public.custom_field_definitions to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Row Level Security policies
--    Read: any active member. Write: Owner, Admin, Asset Manager ("MGR").
--    WITH CHECK repeats the rule on the NEW row, so nobody can write a row
--    into an organization where they are not a manager.
-- -----------------------------------------------------------------------------
alter table public.departments enable row level security;
alter table public.locations enable row level security;
alter table public.asset_categories enable row level security;
alter table public.custom_field_definitions enable row level security;

-- departments -------------------------------------------------------------------
create policy "departments: members can read"
  on public.departments for select to authenticated
  using (public.is_org_member(organization_id));
create policy "departments: managers can create"
  on public.departments for insert to authenticated
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
create policy "departments: managers can update"
  on public.departments for update to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]))
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
create policy "departments: managers can delete"
  on public.departments for delete to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));

-- locations ---------------------------------------------------------------------
create policy "locations: members can read"
  on public.locations for select to authenticated
  using (public.is_org_member(organization_id));
create policy "locations: managers can create"
  on public.locations for insert to authenticated
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
create policy "locations: managers can update"
  on public.locations for update to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]))
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
create policy "locations: managers can delete"
  on public.locations for delete to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));

-- asset_categories --------------------------------------------------------------
create policy "asset_categories: members can read"
  on public.asset_categories for select to authenticated
  using (public.is_org_member(organization_id));
create policy "asset_categories: managers can create"
  on public.asset_categories for insert to authenticated
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
create policy "asset_categories: managers can update"
  on public.asset_categories for update to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]))
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
create policy "asset_categories: managers can delete"
  on public.asset_categories for delete to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));

-- custom_field_definitions ------------------------------------------------------
create policy "custom_fields: members can read"
  on public.custom_field_definitions for select to authenticated
  using (public.is_org_member(organization_id));
create policy "custom_fields: managers can create"
  on public.custom_field_definitions for insert to authenticated
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
create policy "custom_fields: managers can update"
  on public.custom_field_definitions for update to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]))
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
create policy "custom_fields: managers can delete"
  on public.custom_field_definitions for delete to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));
