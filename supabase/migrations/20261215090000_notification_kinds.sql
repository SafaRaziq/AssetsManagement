-- =============================================================================
-- New kinds of notification (2026-12-15). In a file of their own because
-- Postgres only lets a NEW enum value be used after the transaction that added
-- it has finished; the next migration uses them.
-- =============================================================================
alter type public.notification_kind add value if not exists 'message';               -- an Administrator wrote to you
alter type public.notification_kind add value if not exists 'role_request';          -- someone asks for another role
alter type public.notification_kind add value if not exists 'role_request_decided';  -- your role request was approved / declined
alter type public.notification_kind add value if not exists 'employee_registered';   -- someone registered their own staff record
