-- =============================================================================
-- Maintenance photos: pictures of the work BEFORE, DURING and AFTER a job.
--
-- Why: a visual record of the asset's condition, evidence that the work was
-- really done, and an easy way to follow the progress and quality of a job.
--
-- Who may do what (same people who already manage maintenance):
--   see the photos      everyone who can see the job: Administrator, ICT Officer,
--                       Management / Viewer and Auditor see all jobs; Staff only
--                       the jobs of assets they hold (maintenance RLS decides)
--   add photos          Administrator, ICT Officer
--   move to other stage Administrator, ICT Officer
--   delete a photo      Administrator, ICT Officer while the job is open
--                       (Scheduled / In progress). Once the job is Completed or
--                       Cancelled the photos are EVIDENCE: only an Administrator
--                       may still delete them (e.g. a wrong picture).
--
-- The files live in the existing private bucket "asset-files", in the folder of
-- the asset:  <org id>/<asset id>/maintenance/<job id>/<stage>-<time>.jpg
-- so the existing storage rules already decide who may read and upload them
-- (read = whoever can see the asset; upload = Administrator / ICT Officer).
-- =============================================================================

create type public.maintenance_photo_stage as enum ('before', 'during', 'after');

create table public.maintenance_photos (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  maintenance_id  uuid not null,
  stage           public.maintenance_photo_stage not null,
  path            text not null unique check (char_length(path) between 1 and 300),
  created_by      uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  -- The job must be in the same organization; its photos go when the job goes.
  foreign key (organization_id, maintenance_id)
    references public.maintenance_records (organization_id, id) on delete cascade
);

comment on table public.maintenance_photos is
  'Photos of a maintenance job, before / during / after the work (files in bucket asset-files).';

create index maintenance_photos_job_idx on public.maintenance_photos (maintenance_id, stage, created_at);

create trigger prevent_org_change before update on public.maintenance_photos
  for each row execute function public.prevent_org_change();

-- -----------------------------------------------------------------------------
-- Rules checked when a photo is added:
--   1. the file must be in THIS job's folder (so a row can never point to the
--      photo of another asset or another company)
--   2. at most 10 photos per stage (enough for evidence, keeps pages fast)
-- -----------------------------------------------------------------------------
create or replace function public.check_maintenance_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset_id uuid;
begin
  select m.asset_id into v_asset_id
  from public.maintenance_records m
  where m.id = new.maintenance_id and m.organization_id = new.organization_id;

  if v_asset_id is null
     or new.path not like new.organization_id::text || '/' || v_asset_id::text
                          || '/maintenance/' || new.maintenance_id::text || '/%' then
    raise exception 'The photo must be stored in the folder of this maintenance job'
      using errcode = '23514';
  end if;

  if (select count(*) from public.maintenance_photos p
      where p.maintenance_id = new.maintenance_id and p.stage = new.stage) >= 10 then
    raise exception 'A maintenance job can have at most 10 photos per stage'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger check_maintenance_photo before insert on public.maintenance_photos
  for each row execute function public.check_maintenance_photo();
revoke execute on function public.check_maintenance_photo() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Privileges (first gate): add a photo, move it to another stage, delete it.
-- created_by and created_at are filled in by the database, never by the client.
-- -----------------------------------------------------------------------------
revoke all on public.maintenance_photos from anon, authenticated;
grant select, delete on public.maintenance_photos to authenticated;
grant insert (organization_id, maintenance_id, stage, path) on public.maintenance_photos to authenticated;
grant update (stage) on public.maintenance_photos to authenticated;

alter table public.maintenance_photos enable row level security;

-- See a photo when you can see its job. The sub-query runs with YOUR rights, so
-- the maintenance policy decides (staff: only jobs of the assets they hold).
create policy "maintenance photos: visible with the job"
  on public.maintenance_photos for select to authenticated
  using (
    public.is_org_member(organization_id)
    and exists (
      select 1 from public.maintenance_records m
      where m.organization_id = maintenance_photos.organization_id
        and m.id = maintenance_photos.maintenance_id
    )
  );

create policy "maintenance photos: managers can add"
  on public.maintenance_photos for insert to authenticated
  with check (public.has_org_role(organization_id, array['admin', 'asset_manager']::public.org_role[]));

create policy "maintenance photos: managers can move"
  on public.maintenance_photos for update to authenticated
  using (public.has_org_role(organization_id, array['admin', 'asset_manager']::public.org_role[]))
  with check (public.has_org_role(organization_id, array['admin', 'asset_manager']::public.org_role[]));

-- Delete: Administrators always; ICT Officers only while the job is still open.
create policy "maintenance photos: delete while open, admins always"
  on public.maintenance_photos for delete to authenticated
  using (
    public.has_org_role(organization_id, array['admin']::public.org_role[])
    or (
      public.has_org_role(organization_id, array['asset_manager']::public.org_role[])
      and exists (
        select 1 from public.maintenance_records m
        where m.organization_id = maintenance_photos.organization_id
          and m.id = maintenance_photos.maintenance_id
          and m.status in ('scheduled', 'in_progress')
      )
    )
  );

-- -----------------------------------------------------------------------------
-- The same lock on the FILES. The existing storage rule lets Administrators and
-- ICT Officers delete files in their company's folders; this extra RESTRICTIVE
-- rule (it must ALSO pass) protects the photos of finished jobs, so nobody can
-- remove the evidence by deleting the file directly.
-- -----------------------------------------------------------------------------
create or replace function public.maintenance_file_deletable(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  -- Folders: 1 = organization, 2 = asset, 3 = 'maintenance', 4 = job.
  select case
    -- The job is gone (deleted by an Administrator): its files may be cleaned up.
    when not exists (
      select 1 from public.maintenance_records m
      where m.id::text = (storage.foldername(p_path))[4]
        and m.organization_id::text = (storage.foldername(p_path))[1]
    ) then true
    else exists (
      select 1 from public.maintenance_records m
      where m.id::text = (storage.foldername(p_path))[4]
        and m.organization_id::text = (storage.foldername(p_path))[1]
        and (public.has_org_role(m.organization_id, array['admin']::public.org_role[])
             or m.status in ('scheduled', 'in_progress'))
    )
  end
$$;

revoke execute on function public.maintenance_file_deletable(text) from public, anon;
grant execute on function public.maintenance_file_deletable(text) to authenticated;

create policy "asset-files: photos of finished maintenance are locked"
  on storage.objects as restrictive for delete to authenticated
  using (
    -- Only files in a maintenance folder are affected; every other file passes.
    bucket_id <> 'asset-files'
    or coalesce((storage.foldername(objects.name))[3], '') <> 'maintenance'
    or public.maintenance_file_deletable(objects.name)
  );
