-- =============================================================================
-- New asset status "Broken" (step 1 of 2).
-- Statuses are now: Available, In use, Under maintenance, Broken, Lost
-- (+ Disposed, reached only through the disposal workflow).
--   Broken = the asset does not work and is NOT being repaired yet.
--   Under maintenance = a repair / service job is In progress.
-- A new enum value must be committed before it can be used, so the functions
-- that use it are in the next migration (20261222090100_broken_status_rules.sql).
-- =============================================================================
alter type public.asset_status add value if not exists 'broken' after 'under_maintenance';
