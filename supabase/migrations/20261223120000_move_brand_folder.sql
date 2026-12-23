-- =============================================================================
-- Folders in the asset sections (2026-12-23): rename / delete a brand folder.
--
-- In a category folder (e.g. IT assets › Laptop) the assets are grouped in one
-- folder per brand, plus "No brand" for assets without one. Administrators and
-- ICT Officers can now:
--   * "Rename" No brand  = give all those assets a brand (typed or picked),
--   * "Delete" a folder  = move its assets to another brand first.
-- Both are the same database work: move the assets of ONE category from brand A
-- (or no brand) to brand B. Done in one function so it is all-or-nothing.
--
-- Models belong to a brand (assets point to the pair brand + model), so a model
-- moves too: "Dell › Latitude 5440" becomes "Dell Inc › Latitude 5440" (the model
-- is created under the new brand when it is not there yet). The old brand and
-- its models stay in Master data.
-- =============================================================================

create or replace function public.move_brand_folder(
  p_category_id   uuid,
  p_from_brand_id uuid,   -- null = the "No brand" folder
  p_to_brand_name text
)
returns uuid                -- the brand the assets are in now
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org      uuid;
  v_section  public.asset_section;
  v_name     text := btrim(coalesce(p_to_brand_name, ''));
  v_to       uuid;
  v_model    record;
  v_new_model uuid;
begin
  select c.organization_id, c.section into v_org, v_section
  from public.asset_categories c where c.id = p_category_id;
  if v_org is null then
    raise exception 'Category not found';
  end if;
  if not public.has_org_role(v_org, array['owner', 'admin', 'asset_manager']::public.org_role[]) then
    raise exception 'Only Administrators and ICT Officers can change folders';
  end if;
  if v_name = '' then
    raise exception 'Type a brand name';
  end if;
  if length(v_name) > 100 then
    raise exception 'Maximum 100 characters';
  end if;

  -- The target brand: an existing one with that name (any case), else a new one.
  select b.id into v_to from public.brands b
  where b.organization_id = v_org and lower(b.name) = lower(v_name);
  if v_to is null then
    insert into public.brands (organization_id, name, sections)
    values (v_org, v_name, array[v_section])
    returning id into v_to;
  else
    -- Make sure the brand is offered for this section in the asset form.
    update public.brands set sections = array_append(sections, v_section)
    where id = v_to and not (v_section = any (sections));
  end if;

  if v_to is not distinct from p_from_brand_id then
    return v_to; -- same folder: nothing to move
  end if;

  -- Each model used by the moving assets: find or create the same model under the new brand.
  for v_model in
    select distinct m.id, m.name
    from public.assets a join public.models m on m.id = a.model_id
    where a.organization_id = v_org and a.category_id = p_category_id
      and a.brand_id is not distinct from p_from_brand_id
  loop
    select nm.id into v_new_model from public.models nm
    where nm.brand_id = v_to and lower(nm.name) = lower(v_model.name);
    if v_new_model is null then
      insert into public.models (organization_id, brand_id, name)
      values (v_org, v_to, v_model.name)
      returning id into v_new_model;
    end if;
    update public.assets set brand_id = v_to, model_id = v_new_model
    where organization_id = v_org and category_id = p_category_id
      and brand_id is not distinct from p_from_brand_id and model_id = v_model.id;
  end loop;

  -- Assets without a model.
  update public.assets set brand_id = v_to
  where organization_id = v_org and category_id = p_category_id
    and brand_id is not distinct from p_from_brand_id and model_id is null;

  return v_to;
end;
$$;
revoke execute on function public.move_brand_folder(uuid, uuid, text) from public, anon;
grant execute on function public.move_brand_folder(uuid, uuid, text) to authenticated;
