-- =============================================================================
-- Replacement item / upgrade requests (step 1 of 2): two new kinds of notification.
-- A new enum value can only be USED after the migration that adds it, so the
-- table and trigger that use them are in 20261223140100_item_requests.sql.
-- =============================================================================
alter type public.notification_kind add value if not exists 'item_request';          -- to Admins / ICT Officers
alter type public.notification_kind add value if not exists 'item_request_decided';  -- to the applicant
