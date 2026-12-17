-- =============================================================================
-- Real pictures on the Asset requests page (2026-12-17).
--
-- The picture of an asset that is open for requests is:
--   1. its own photo, or
--   2. if it has none: the newest photo of another asset of the SAME MODEL
--      (e.g. a spare Dell Latitude 5440 shows the photo of the Latitude 5440
--      that is already in use: they look the same), or
--   3. nothing: the page then shows an icon of the category.
-- =============================================================================

-- The picture of one asset (rule above). SECURITY DEFINER: the other asset of
-- the same model may be one the caller can't see; only its photo path is used.
create or replace function public.asset_display_photo(p_asset_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    a.photo_path,
    (select b.photo_path from public.assets b
      where b.organization_id = a.organization_id
        and b.model_id = a.model_id
        and b.photo_path is not null
      order by b.updated_at desc
      limit 1)
  )
  from public.assets a
  where a.id = p_asset_id;
$$;
revoke execute on function public.asset_display_photo(uuid) from public, anon, authenticated;

-- The list uses that picture.
create or replace function public.requestable_assets()
returns table (
  id            uuid,
  asset_tag     text,
  name          text,
  category      text,
  section       public.asset_section,
  brand         text,
  model         text,
  location      text,
  specs         jsonb,
  photo_path    text,       -- own photo, else a photo of the same model, else null
  requested     boolean,
  requested_by_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.asset_tag, a.name, c.name, c.section, b.name, m.name, l.name, a.custom_fields,
         public.asset_display_photo(a.id),
         r.id is not null, coalesce(r.requested_by = (select auth.uid()), false)
  from public.assets a
  join public.asset_categories c on c.id = a.category_id
  left join public.brands b on b.id = a.brand_id
  left join public.models m on m.id = a.model_id
  left join public.locations l on l.id = a.location_id
  left join public.asset_requests r on r.asset_id = a.id and r.status = 'pending'
  where a.requestable
    and a.status = 'available'
    and a.assigned_employee_id is null
    and public.is_org_member(a.organization_id)
  order by c.name, b.name nulls last, m.name nulls last, a.asset_tag;
$$;

-- Storage: members may read exactly the pictures that list shows.
create or replace function public.is_requestable_photo(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assets a
    where a.requestable
      and a.status = 'available'
      and a.assigned_employee_id is null
      and public.is_org_member(a.organization_id)
      and public.asset_display_photo(a.id) = p_path
  );
$$;
