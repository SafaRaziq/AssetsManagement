-- =============================================================================
-- A picture for every asset (2026-12-17).
--
-- Everywhere an asset is shown (lists, model folders, the asset page) its
-- picture is the same as on the Asset requests page: its own photo, else the
-- newest photo of another asset of the SAME MODEL (asset_display_photo(),
-- 20261217120000 migration), else the app shows an icon of the category.
--
-- 1. asset_display_photos(ids): the picture of each asset the caller may see.
-- 2. Storage: a member may read a borrowed model photo when it is the picture
--    of an asset they may see (Staff: the assets they hold; everyone: assets
--    open for requests). Managers, viewers and auditors could already read
--    every asset file.
-- =============================================================================

-- May the caller see this asset? Same rule as the assets RLS policy, plus
-- "open for requests and in the store" (the Asset requests page).
create or replace function public.can_see_asset(p_asset public.assets)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_org_role(p_asset.organization_id,
           array['owner', 'admin', 'asset_manager', 'viewer', 'auditor']::public.org_role[])
      or exists (
           select 1 from public.employees e
           where e.id = p_asset.assigned_employee_id
             and e.user_id = (select auth.uid())
             and public.is_org_member(p_asset.organization_id))
      or (p_asset.requestable and p_asset.status = 'available' and p_asset.assigned_employee_id is null
          and public.is_org_member(p_asset.organization_id));
$$;
revoke execute on function public.can_see_asset(public.assets) from public, anon, authenticated;

-- 1. Pictures for a list of assets (only those the caller may see).
create or replace function public.asset_display_photos(p_ids uuid[])
returns table (asset_id uuid, photo_path text, own boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, public.asset_display_photo(a.id), a.photo_path is not null
  from public.assets a
  where a.id = any (p_ids)
    and public.can_see_asset(a)
    and public.asset_display_photo(a.id) is not null;
$$;
revoke execute on function public.asset_display_photos(uuid[]) from public, anon;
grant execute on function public.asset_display_photos(uuid[]) to authenticated;

-- 2. One storage rule for "the picture of an asset I may see" (replaces the
--    requests-only rule of the 20261217110000 migration).
create or replace function public.is_visible_display_photo(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assets a
    where public.can_see_asset(a)
      and public.asset_display_photo(a.id) = p_path
  );
$$;
revoke execute on function public.is_visible_display_photo(text) from public, anon;
grant execute on function public.is_visible_display_photo(text) to authenticated;

drop policy "asset-files: read photos of assets open for requests" on storage.objects;
drop function public.is_requestable_photo(text);

create policy "asset-files: read the picture of an asset you may see"
  on storage.objects for select to authenticated
  using (bucket_id = 'asset-files' and public.is_visible_display_photo(objects.name));
