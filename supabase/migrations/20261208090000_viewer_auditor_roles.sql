-- =============================================================================
-- Two new read-only roles:
--   viewer  = "Management / Viewer": sees the whole asset register, changes nothing.
--   auditor = "Auditor": like viewer, plus the relocation history (and later the
--             audit log), for checking records.
-- (Labels shown in the app live in lib/permissions.ts; asset_manager is shown as
-- "ICT Officer".)
--
-- New enum values must be committed before they can be used, so the policies
-- that use them are in the next migration.
-- =============================================================================
alter type public.org_role add value if not exists 'viewer';
alter type public.org_role add value if not exists 'auditor';
