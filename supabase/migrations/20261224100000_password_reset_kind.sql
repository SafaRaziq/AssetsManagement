-- =============================================================================
-- Forgot password (step 1 of 2): a new kind of notification for Administrators.
-- A new enum value can only be USED after the migration that adds it, so the
-- table and trigger that use it are in 20261224100100_password_reset_requests.sql.
-- =============================================================================
alter type public.notification_kind add value if not exists 'password_reset';  -- to Administrators
