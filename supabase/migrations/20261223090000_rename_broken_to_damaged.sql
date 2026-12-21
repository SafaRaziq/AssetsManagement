-- =============================================================================
-- Rename the asset status "broken" to "damaged" (the student's choice of word).
--
-- RENAME VALUE keeps every asset that had the old value: it simply has the new
-- name now. The maintenance trigger mentions the value by name, so it is
-- created again with the new word (otherwise it would fail at run time).
-- =============================================================================
alter type public.asset_status rename value 'broken' to 'damaged';

-- Same function as in 20261222090100_broken_status_rules.sql, 'broken' -> 'damaged'.
-- When a repair starts, a Damaged asset goes to "Under maintenance" too; when no
-- job is running any more it is back in service (In use if someone holds it).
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
     where id = v_asset_id and status in ('available', 'in_use', 'damaged');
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
