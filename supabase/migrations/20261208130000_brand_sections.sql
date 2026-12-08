-- =============================================================================
-- Brands belong to sections.
--   Before: the asset form offered EVERY brand, so a laptop could get "Toyota".
--   Now:    each brand lists the sections it is used in, e.g.
--             Dell   -> {it}
--             Toyota -> {vehicle}
--             HP     -> {it, office_equipment}   (laptops AND printers)
--           and the asset form only offers brands of the chosen category's section.
-- =============================================================================

-- New brands are IT brands unless the manager ticks other sections.
alter table public.brands
  add column sections public.asset_section[] not null default '{it}';

-- Existing brands: take the sections of the assets that already use them.
update public.brands b
   set sections = used.sections
  from (
    select a.brand_id, array_agg(distinct c.section order by c.section) as sections
      from public.assets a
      join public.asset_categories c on c.id = a.category_id
     where a.brand_id is not null
     group by a.brand_id
  ) used
 where used.brand_id = b.id;

-- At least one section. (cardinality() of a NOT NULL array is never NULL.)
alter table public.brands
  add constraint brands_has_section check (cardinality(sections) >= 1);

comment on column public.brands.sections is 'Sections whose asset form offers this brand (e.g. {it, office_equipment}).';

-- Managers may set it (the existing RLS policies on brands still decide who is a manager).
grant insert (sections), update (sections) on public.brands to authenticated;
