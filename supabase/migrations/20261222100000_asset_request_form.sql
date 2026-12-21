-- =============================================================================
-- Asset undertaking form: the printable "I take responsibility for this asset"
-- form for an asset request (page /print/undertaking/<request id>).
--
-- After asking for an asset, the requester prints the form, signs it and hands
-- it to the ICT Officer / Administrator. Everything the form shows comes from
-- this ONE function, because Staff may not read the asset register (RLS).
--
-- Who may read a form: the person who made the request, and Administrators /
-- ICT Officers of the company (they check and sign it). Nobody else.
-- What it returns: names and details needed on paper. NOT the purchase cost.
-- =============================================================================
create or replace function public.asset_request_form(p_request_id uuid)
returns table (
  request_id     uuid,
  status         public.asset_request_status,
  reason         text,
  created_at     timestamptz,
  reviewed_at    timestamptz,
  reviewer_name  text,
  company_name   text,
  employee_name  text,
  staff_no       text,
  job_title      text,
  department     text,
  email          text,
  asset_tag      text,
  old_tag        text,
  asset_name     text,
  serial_number  text,
  category       text,
  brand          text,
  model          text,
  custom_fields  jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.status, r.reason, r.created_at, r.reviewed_at,
         rv.full_name, o.name,
         e.full_name, e.staff_no, e.job_title, d.name, p.email,
         a.asset_tag, a.old_tag, a.name, a.serial_number,
         c.name, b.name, m.name, a.custom_fields
  from public.asset_requests r
  join public.organizations o on o.id = r.organization_id
  join public.assets a on a.id = r.asset_id
  join public.employees e on e.id = r.employee_id
  left join public.departments d on d.id = e.department_id
  left join public.asset_categories c on c.id = a.category_id
  left join public.brands b on b.id = a.brand_id
  left join public.models m on m.id = a.model_id
  left join public.profiles p on p.id = r.requested_by
  left join public.profiles rv on rv.id = r.reviewed_by
  where r.id = p_request_id
    and public.is_org_member(r.organization_id)
    and (r.requested_by = (select auth.uid())
         or public.has_org_role(r.organization_id, array['admin', 'asset_manager']::public.org_role[]));
$$;

revoke execute on function public.asset_request_form(uuid) from public, anon;
grant execute on function public.asset_request_form(uuid) to authenticated;
