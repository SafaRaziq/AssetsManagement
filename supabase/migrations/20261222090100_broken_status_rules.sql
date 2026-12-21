-- =============================================================================
-- "Broken" status (step 2 of 2): the maintenance rule.
--
-- When a repair job starts (In progress), a Broken asset also goes to
-- "Under maintenance" (before: only Available / In use did). When no job is
-- running any more, the asset is back in service: In use if someone holds it,
-- else Available. (If a repair was cancelled and the asset is still broken,
-- an Administrator / ICT Officer sets "Broken" again on the asset's Edit page.)
--
-- A broken asset may still be held by someone (their laptop broke): the holder
-- is kept, so after the repair it is "In use" again for the same person.
-- =============================================================================
create or replace function public.sync_asset_maintenance_status()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_asset_id uuid;
begin
  -- Nothing to do unless the job is, or was, in progress.
  if not ((tg_op <> 'INSERT' and old.status = 'in_progress')
          or (tg_op <> 'DELETE' and new.status = 'in_progress')) then
    return null;
  end if;

  v_asset_id := case when tg_op = 'DELETE' then old.asset_id else new.asset_id end;

  if exists (select 1 from public.maintenance_records m
             where m.asset_id = v_asset_id and m.status = 'in_progress') then
    -- At least one job is running: the asset is in the workshop.
    -- (Lost and disposed assets keep their status.)
    update public.assets
       set status = 'under_maintenance'
     where id = v_asset_id and status in ('available', 'in_use', 'broken');
  else
    -- No job running any more: back to normal. Someone holds it -> In use.
    update public.assets
       set status = case when assigned_employee_id is null then 'available'::public.asset_status
                         else 'in_use'::public.asset_status end
     where id = v_asset_id and status = 'under_maintenance';
  end if;
  return null;  -- AFTER trigger: the return value is ignored
end;
$$;
