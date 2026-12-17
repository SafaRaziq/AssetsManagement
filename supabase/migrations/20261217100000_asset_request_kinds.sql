-- =============================================================================
-- New kinds of notification for asset requests (2026-12-17). In a file of their
-- own because Postgres only lets a NEW enum value be used after the transaction
-- that added it has finished; the next migration uses them.
-- =============================================================================
alter type public.notification_kind add value if not exists 'asset_request';          -- someone asks for an asset
alter type public.notification_kind add value if not exists 'asset_request_decided';  -- your asset request was approved / rejected
