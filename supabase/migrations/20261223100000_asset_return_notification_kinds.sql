-- =============================================================================
-- Asset returns (step 1 of 2): two new kinds of notification.
-- A new enum value can only be USED after the migration that adds it, so the
-- table and trigger that use them are in 20261223100100_asset_returns.sql.
-- =============================================================================
alter type public.notification_kind add value if not exists 'asset_return';          -- to Admins / ICT Officers
alter type public.notification_kind add value if not exists 'asset_return_decided';  -- to the person returning
