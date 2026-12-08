-- =============================================================================
-- Read access for the viewer and auditor roles.
-- They get NO insert/update/delete policies anywhere, so the database refuses
-- every change they try (that is what makes them read-only).
-- Master data (departments, locations, categories, brands...) is already
-- readable by every member, and asset photos follow the assets policy.
-- =============================================================================

-- Assets: managers, viewers and auditors see all; staff see their own.
drop policy "assets: managers see all, staff see their own" on public.assets;
create policy "assets: managers and read-only roles see all, staff see their own"
  on public.assets for select to authenticated
  using (
    public.has_org_role(organization_id,
      array['owner', 'admin', 'asset_manager', 'viewer', 'auditor']::public.org_role[])
    or public.is_my_employee(assigned_employee_id)
  );

-- Employees: needed to show who holds each asset.
drop policy "employees: managers see all, staff see themselves" on public.employees;
create policy "employees: managers and read-only roles see all, staff see themselves"
  on public.employees for select to authenticated
  using (
    public.has_org_role(organization_id,
      array['owner', 'admin', 'asset_manager', 'viewer', 'auditor']::public.org_role[])
    or (user_id = (select auth.uid()) and public.is_org_member(organization_id))
  );

-- Relocation history: auditors yes, viewers no (they only need the current state).
drop policy "asset_movements: managers see all, staff see moves to them" on public.asset_movements;
create policy "asset_movements: managers and auditors see all, staff see moves to them"
  on public.asset_movements for select to authenticated
  using (
    public.has_org_role(organization_id,
      array['owner', 'admin', 'asset_manager', 'auditor']::public.org_role[])
    or public.is_my_employee(to_employee_id)
  );
