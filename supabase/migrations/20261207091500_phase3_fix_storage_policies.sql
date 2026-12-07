-- =============================================================================
-- Phase 3 fix: storage policies for the "asset-files" bucket.
--
-- Bug: inside "exists (select 1 from public.assets a where ... name ...)" the
-- word `name` meant the ASSET's name column (assets.name), not the file path
-- (storage.objects.name), because the inner table has a column with the same
-- name. Uploads were therefore always refused. The pgTAP test caught it.
-- Fix: write `objects.name` so it always means the file path.
-- =============================================================================

drop policy "asset-files: read files of visible assets" on storage.objects;
drop policy "asset-files: managers can upload" on storage.objects;
drop policy "asset-files: managers can update" on storage.objects;
drop policy "asset-files: managers can delete" on storage.objects;

-- Read a file: allowed when you can see the asset in folder 2 (the assets RLS
-- policy decides, so staff only see files of their own assets).
create policy "asset-files: read files of visible assets"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'asset-files'
    and exists (
      select 1 from public.assets a
      where a.organization_id::text = (storage.foldername(objects.name))[1]
        and a.id::text = (storage.foldername(objects.name))[2]
    )
  );

-- Upload / replace: only managers, and only inside the folder of an asset that
-- really exists in that organization.
create policy "asset-files: managers can upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'asset-files'
    and exists (
      select 1 from public.assets a
      where a.organization_id::text = (storage.foldername(objects.name))[1]
        and a.id::text = (storage.foldername(objects.name))[2]
        and public.has_org_role(a.organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[])
    )
  );

create policy "asset-files: managers can update"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'asset-files'
    and exists (
      select 1 from public.assets a
      where a.organization_id::text = (storage.foldername(objects.name))[1]
        and a.id::text = (storage.foldername(objects.name))[2]
        and public.has_org_role(a.organization_id, array['owner', 'admin', 'asset_manager']::public.org_role[])
    )
  );

-- Delete: checks the organization only, because the photo of a deleted asset is
-- removed right after the asset row is gone.
create policy "asset-files: managers can delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'asset-files'
    and exists (
      select 1 from public.organizations o
      where o.id::text = (storage.foldername(objects.name))[1]
        and public.has_org_role(o.id, array['owner', 'admin', 'asset_manager']::public.org_role[])
    )
  );
