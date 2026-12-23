-- =============================================================================
-- Low stock / availability alert: "Minimum available" per asset category.
--
-- Example: Laptop = 5 means "we want at least 5 laptops Available (in the IT Store)
-- for new employees". The dashboard warns when fewer are Available.
-- Empty (NULL) = no alert for this category.
--
-- Only a new column: the existing RLS policies of asset_categories already let
-- Administrators and ICT Officers change a category, and every member read it.
-- =============================================================================

alter table public.asset_categories
  add column min_available integer;

-- "is null or ..." so the check can never evaluate to NULL (NULL counts as passed).
alter table public.asset_categories
  add constraint asset_categories_min_available_check
  check (min_available is null or (min_available >= 0 and min_available <= 100000));

comment on column public.asset_categories.min_available is
  'Dashboard low-stock alert: warn when fewer assets of this category are Available. NULL = no alert.';

-- Column-level privileges: the app may set it when adding or editing a category.
grant insert (min_available), update (min_available) on public.asset_categories to authenticated;
