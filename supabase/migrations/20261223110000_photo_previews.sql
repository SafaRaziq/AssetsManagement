-- =============================================================================
-- Small preview photos for the lists (2026-12-22).
--
-- Next to every asset photo the app now saves a small copy (lib/photo-thumbs.ts):
--   {org}/{asset}/photo-123.jpg  ->  {org}/{asset}/photo-123.thumb.webp
-- Lists (asset list, model folders, dashboard, asset requests) show the small
-- copy, so a page downloads ~30 KB per picture instead of up to 4 MB.
--
-- Who may read a preview?
-- * In the asset's own folder: the existing rule "read files of visible
--   assets" already covers it (same folder as the photo).
-- * A BORROWED photo (an asset without a photo shows the photo of another
--   asset of the same model): is_visible_display_photo() allowed only the
--   photo itself. It now also allows that photo's preview.
-- =============================================================================

-- The preview path of a photo. Same rule as thumbPathOf() in lib/photo-thumbs.ts:
-- drop the file extension, add ".thumb.webp".
create or replace function public.photo_thumb_path(p_path text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(p_path, '\.[^./]+$', '') || '.thumb.webp';
$$;
revoke execute on function public.photo_thumb_path(text) from public, anon;
grant execute on function public.photo_thumb_path(text) to authenticated;

-- "The picture of an asset I may see": the photo, or now also its preview.
create or replace function public.is_visible_display_photo(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.assets a
    cross join lateral (select public.asset_display_photo(a.id) as photo) d
    where public.can_see_asset(a)
      and p_path in (d.photo, public.photo_thumb_path(d.photo))
  );
$$;
revoke execute on function public.is_visible_display_photo(text) from public, anon;
grant execute on function public.is_visible_display_photo(text) to authenticated;
