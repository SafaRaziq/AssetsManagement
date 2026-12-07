-- =============================================================================
-- Phase 3: asset register
--   assets table (+ automatic asset tags), photo storage bucket "asset-files"
--
-- Security model (docs/DATABASE_DESIGN.md §6):
--   - Owner, Admin, Asset Manager ("MGR") can see, create and edit all assets
--   - Staff can only see assets assigned to them (assignment comes in Phase 4)
--   - only Owner and Admin can delete an asset record (for mistakes; real assets
--     leave through the disposal workflow in Phase 6)
-- =============================================================================

-- Trigram search (fast "contains" search on name, tag and serial number).
create extension if not exists pg_trgm with schema extensions;

-- -----------------------------------------------------------------------------
-- 1. Enumerated type
-- -----------------------------------------------------------------------------
create type public.asset_status as enum ('available', 'in_use', 'under_maintenance', 'lost', 'disposed');

-- -----------------------------------------------------------------------------
-- 2. The assets table
-- -----------------------------------------------------------------------------
create table public.assets (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  -- Filled in by the generate_asset_tag trigger (e.g. AST-00001). Users never type it.
  asset_tag        text not null,
  name             text not null check (char_length(btrim(name)) between 1 and 200),
  category_id      uuid not null,
  department_id    uuid,
  location_id      uuid,
  status           public.asset_status not null default 'available',
  -- Current holder. Only the check-out / check-in functions (Phase 4) change it.
  assigned_to      uuid,
  purchase_date    date,
  purchase_cost    numeric(14, 2) check (purchase_cost is null or purchase_cost >= 0),
  supplier         text check (supplier is null or char_length(supplier) <= 200),
  warranty_expiry  date,
  serial_number    text check (serial_number is null or char_length(serial_number) <= 100),
  -- Path of the photo in the Storage bucket "asset-files": {org id}/{asset id}/{file}
  photo_path       text check (photo_path is null or char_length(photo_path) <= 500),
  notes            text check (notes is null or char_length(notes) <= 2000),
  -- Values of the category's custom fields, keyed by field_key: {"plate_number": "WXY 1234"}
  custom_fields    jsonb not null default '{}'::jsonb check (jsonb_typeof(custom_fields) = 'object'),
  created_by       uuid references public.profiles (id) on delete set null,
  updated_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  unique (organization_id, id),          -- for composite FKs from later tables
  unique (organization_id, asset_tag),   -- tags are unique inside one organization

  -- Composite foreign keys: category, department, location and holder must all
  -- belong to the SAME organization as the asset. A department, location or
  -- category that is still used by assets cannot be deleted (default: restrict).
  foreign key (organization_id, category_id)   references public.asset_categories (organization_id, id),
  foreign key (organization_id, department_id) references public.departments (organization_id, id),
  foreign key (organization_id, location_id)   references public.locations (organization_id, id),
  foreign key (organization_id, assigned_to)
    references public.organization_members (organization_id, user_id)
    on delete set null (assigned_to),

  -- "In use" only makes sense when someone holds the asset, and a held asset
  -- cannot be "available". (Both expressions are always true/false, never NULL.)
  constraint assets_in_use_needs_holder check (status <> 'in_use' or assigned_to is not null),
  constraint assets_holder_not_available check (assigned_to is null or status <> 'available')
);

comment on table public.assets is 'The asset register: every item the organization owns.';

create index assets_org_status_idx     on public.assets (organization_id, status);
create index assets_org_category_idx   on public.assets (organization_id, category_id);
create index assets_org_department_idx on public.assets (organization_id, department_id);
create index assets_org_location_idx   on public.assets (organization_id, location_id);
create index assets_org_assigned_idx   on public.assets (organization_id, assigned_to);
create index assets_org_warranty_idx   on public.assets (organization_id, warranty_expiry);
create index assets_org_created_idx    on public.assets (organization_id, created_at desc);
-- Search: "contains" (ILIKE '%text%') can use these trigram indexes.
create index assets_name_trgm_idx   on public.assets using gin (name extensions.gin_trgm_ops);
create index assets_tag_trgm_idx    on public.assets using gin (asset_tag extensions.gin_trgm_ops);
create index assets_serial_trgm_idx on public.assets using gin (serial_number extensions.gin_trgm_ops);

-- -----------------------------------------------------------------------------
-- 3. Triggers
-- -----------------------------------------------------------------------------
create trigger set_updated_at before update on public.assets
  for each row execute function public.set_updated_at();
create trigger prevent_org_change before update on public.assets
  for each row execute function public.prevent_org_change();

-- 3.1 Asset tag: "{prefix}-{number}", e.g. AST-00001.
--     UPDATE ... RETURNING locks the organization row, so two assets created at
--     the same moment can never get the same number. SECURITY DEFINER because
--     Asset Managers are not allowed to update the organizations table themselves.
create or replace function public.generate_asset_tag()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prefix text;
  v_number integer;
begin
  update public.organizations
     set next_asset_number = next_asset_number + 1
   where id = new.organization_id
  returning asset_tag_prefix, next_asset_number - 1 into v_prefix, v_number;

  if v_prefix is null then
    raise exception 'Organization not found';
  end if;

  new.asset_tag := v_prefix || '-' || lpad(v_number::text, 5, '0');
  return new;
end;
$$;

create trigger generate_asset_tag before insert on public.assets
  for each row execute function public.generate_asset_tag();

-- 3.2 Who created / last changed the asset (taken from the login, cannot be faked).
create or replace function public.set_asset_user_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
  end if;
  new.updated_by := (select auth.uid());
  return new;
end;
$$;

create trigger set_asset_user_columns before insert or update on public.assets
  for each row execute function public.set_asset_user_columns();

revoke execute on function public.generate_asset_tag() from public, anon, authenticated;
revoke execute on function public.set_asset_user_columns() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. Table privileges (first gate). Not granted, so never set by users directly:
--    asset_tag (trigger), assigned_to (Phase 4 functions), created_by/updated_by
--    (trigger), organization_id on update.
-- -----------------------------------------------------------------------------
revoke all on public.assets from anon, authenticated;

grant select, delete on public.assets to authenticated;
grant insert (organization_id, name, category_id, department_id, location_id, status,
              purchase_date, purchase_cost, supplier, warranty_expiry, serial_number,
              photo_path, notes, custom_fields)
  on public.assets to authenticated;
grant update (name, category_id, department_id, location_id, status,
              purchase_date, purchase_cost, supplier, warranty_expiry, serial_number,
              photo_path, notes, custom_fields)
  on public.assets to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Row Level Security (second gate)
-- -----------------------------------------------------------------------------
alter table public.assets enable row level security;

create policy "assets: managers see all, staff see their own"
  on public.assets for select to authenticated
  using (
    public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[])
    or (assigned_to = (select auth.uid()) and public.is_org_member(organization_id))
  );

create policy "assets: managers can create"
  on public.assets for insert to authenticated
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));

create policy "assets: managers can update"
  on public.assets for update to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]))
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[]));

create policy "assets: owners and admins can delete"
  on public.assets for delete to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[]));

-- -----------------------------------------------------------------------------
-- 6. Storage: private bucket "asset-files" for photos (and documents later).
--    Path convention: {organization_id}/{asset_id}/{file name}
--    Files are shown with short-lived signed URLs, never public links.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('asset-files', 'asset-files', false, 5242880,  -- 5 MB
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- Read a file: allowed when you can see the asset in folder 2 (the assets RLS
-- policy above decides, so staff only see files of their own assets).
create policy "asset-files: read files of visible assets"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'asset-files'
    and exists (
      select 1 from public.assets a
      where a.organization_id::text = (storage.foldername(name))[1]
        and a.id::text = (storage.foldername(name))[2]
    )
  );

-- Upload / replace / delete: only managers of the asset's organization, and
-- only inside the folder of an asset that really exists in that organization.
create policy "asset-files: managers can upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'asset-files'
    and exists (
      select 1 from public.assets a
      where a.organization_id::text = (storage.foldername(name))[1]
        and a.id::text = (storage.foldername(name))[2]
        and public.has_org_role(a.organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[])
    )
  );

create policy "asset-files: managers can update"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'asset-files'
    and exists (
      select 1 from public.assets a
      where a.organization_id::text = (storage.foldername(name))[1]
        and a.id::text = (storage.foldername(name))[2]
        and public.has_org_role(a.organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[])
    )
  );

-- Delete does not require the asset row to exist any more: when an asset is
-- deleted, its photo is removed right after. So we check the organization only.
create policy "asset-files: managers can delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'asset-files'
    and exists (
      select 1 from public.organizations o
      where o.id::text = (storage.foldername(name))[1]
        and public.has_org_role(o.id, array['owner', 'admin', 'asset_manager']::public.org_role[])
    )
  );
