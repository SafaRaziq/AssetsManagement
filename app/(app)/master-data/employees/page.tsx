import { EmployeeDialog } from "@/components/master-data/employee-dialog";
import { EmployeeTable } from "@/components/master-data/employee-table";
import { Card, CardContent } from "@/components/ui/card";
import { buildLocationTree } from "@/lib/locations";
import { requireMasterDataAccess } from "@/lib/master-data";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Employees" };

/**
 * Employees: the people who can hold assets. Most of them never log in, so
 * they are a separate list from "Users & members" (login accounts). A login
 * can be linked to an employee so that person sees their own assets.
 * The list has a search box (components/master-data/employee-table.tsx).
 */
export default async function EmployeesPage() {
  const t = await getT(); // English / Malay (lib/i18n)
  const { organization } = await requireMasterDataAccess();
  const supabase = await createClient();

  const [{ data: employees }, { data: departments }, { data: locations }, { data: members }] = await Promise.all([
    supabase.from("employees")
      .select("id, full_name, staff_no, email, phone, job_title, department_id, location_id, user_id, is_active, department:departments(name)")
      .eq("organization_id", organization.id)
      .order("full_name"),
    supabase.from("departments").select("id, name").eq("organization_id", organization.id).eq("is_active", true).order("name"),
    supabase.from("locations").select("id, parent_id, name, address, is_active").eq("organization_id", organization.id),
    supabase.from("organization_members")
      .select("user_id, profile:profiles!organization_members_user_id_fkey(full_name, email)")
      .eq("organization_id", organization.id),
  ]);

  const tree = buildLocationTree(locations ?? []);
  const locationPath = new Map(tree.map((l) => [l.id, l.path]));
  const options = {
    departments: (departments ?? []).map((d) => ({ value: d.id, label: d.name })),
    locations: tree.filter((l) => l.is_active).map((l) => ({ value: l.id, label: l.path })),
    logins: (members ?? []).map((m) => ({
      value: m.user_id,
      label: m.profile?.full_name ? `${m.profile.full_name} (${m.profile.email})` : (m.profile?.email ?? t("Unknown")),
    })),
    // Every staff number in use, for the searchable list in the Add / Edit form.
    usedStaffNos: (employees ?? [])
      .filter((e) => e.staff_no)
      .map((e) => ({ staffNo: e.staff_no as string, name: e.full_name })),
  };
  const loginName = new Map(options.logins.map((l) => [l.value, l.label]));

  return (
    <div className="grid max-w-6xl gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("Employees")}</h1>
          <p className="text-muted-foreground">{t("People who can hold assets. They don't need a login.")}</p>
        </div>
        <EmployeeDialog {...options} />
      </div>

      <Card>
        <CardContent>
          {employees?.length ? (
            // Client component: the search box filters this list while you type.
            <EmployeeTable
              employees={employees}
              locationPath={Object.fromEntries(locationPath)}
              loginName={Object.fromEntries(loginName)}
              options={options}
            />
          ) : (
            <p className="py-8 text-center text-muted-foreground">{t("No employees yet. Add the people who hold assets.")}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
