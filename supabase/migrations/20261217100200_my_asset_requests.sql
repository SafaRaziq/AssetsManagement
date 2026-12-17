-- =============================================================================
-- "My requests" on the Asset requests page (2026-12-17).
-- Staff may not read the asset register (RLS), so a plain select on
-- asset_requests would show their requests without the asset's tag and name.
-- This function returns the caller's OWN requests with just those two fields.
-- =============================================================================
create or replace function public.my_asset_requests()
returns table (
  id           uuid,
  status       public.asset_request_status,
  reason       text,
  review_notes text,
  created_at   timestamptz,
  reviewed_at  timestamptz,
  asset_id     uuid,
  asset_tag    text,
  asset_name   text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.status, r.reason, r.review_notes, r.created_at, r.reviewed_at, a.id, a.asset_tag, a.name
  from public.asset_requests r
  join public.assets a on a.id = r.asset_id
  where r.requested_by = (select auth.uid())
    and public.is_org_member(r.organization_id)
  order by r.created_at desc
  limit 50;
$$;

revoke execute on function public.my_asset_requests() from public, anon;
grant execute on function public.my_asset_requests() to authenticated;
