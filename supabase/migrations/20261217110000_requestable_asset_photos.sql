-- =============================================================================
-- Photos on the Asset requests page (2026-12-17).
--
-- 1. requestable_assets() also returns the asset's photo path.
-- 2. Storage: any member may read the PHOTO (only the photo, no other files) of
--    an asset that is open for requests and in the store. Staff normally only
--    see files of assets they hold.
--    The check is a SECURITY DEFINER function: inside a storage policy the
--    assets table is read as the logged-in user, and Staff can't see these
--    assets through the assets RLS policy.
-- =============================================================================

-- 1. Same function, one more column (the return type changes: drop + create).
drop function public.requestable_assets();
create function public.requestable_assets()
returns table (
  id            uuid,
  asset_tag     text,
  name          text,
  category      text,
  section       public.asset_section,
  brand         text,
  model         text,
  location      text,
  specs         jsonb,      -- the category's extra fields, e.g. CPU / RAM of a laptop
  photo_path    text,       -- file in the asset-files bucket, or null
  requested     boolean,    -- someone already asked: waiting for approval
  requested_by_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.asset_tag, a.name, c.name, c.section, b.name, m.name, l.name, a.custom_fields, a.photo_path,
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
revoke execute on function public.requestable_assets() from public, anon;
grant execute on function public.requestable_assets() to authenticated;

-- 2. Is this file the photo of an asset that is open for requests, in my company?
create or replace function public.is_requestable_photo(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assets a
    where a.photo_path = p_path
      and a.requestable
      and a.status = 'available'
      and a.assigned_employee_id is null
      and public.is_org_member(a.organization_id)
  );
$$;
revoke execute on function public.is_requestable_photo(text) from public, anon;
grant execute on function public.is_requestable_photo(text) to authenticated;

create policy "asset-files: read photos of assets open for requests"
  on storage.objects for select to authenticated
  using (bucket_id = 'asset-files' and public.is_requestable_photo(objects.name));
