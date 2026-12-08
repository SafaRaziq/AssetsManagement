-- =============================================================================
-- Single company: this system is installed for ONE company.
--
-- The tables keep their organization_id columns and RLS policies (every row still
-- belongs to "the" organization, and the security rules stay as a second line of
-- defence), but from now on the database refuses a second organization.
--
-- How a fresh installation starts: the first person to sign up opens /setup,
-- creates the company and becomes its Administrator (Owner). After that, new users
-- are only added by an Administrator (Add user, or an invitation link).
-- =============================================================================

-- 1. Stop with a clear message if this database still has several companies.
do $$
begin
  if (select count(*) from public.organizations) > 1 then
    raise exception 'This database has more than one organization. Keep one and delete the others first.';
  end if;
end $$;

-- 2. At most one row. A unique index on a constant expression: every row has the
--    value "true", so a second row would be a duplicate and is rejected (23505).
create unique index organizations_only_one on public.organizations ((true));

-- 3. Logged-out pages (landing page, login, setup) need to know the company name and
--    whether setup is done, but RLS hides the organizations table from them.
--    This function returns ONLY those two things, nothing else.
create or replace function public.get_company_info()
returns table (name text, is_set_up boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select o.name from public.organizations o limit 1),
    exists (select 1 from public.organizations);
$$;

revoke all on function public.get_company_info() from public;
grant execute on function public.get_company_info() to anon, authenticated;
