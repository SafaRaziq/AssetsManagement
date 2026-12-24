import { deleteDepartment } from "@/app/(app)/master-data/actions";
import { DeleteButton } from "@/components/master-data/delete-button";
import { DepartmentDialog } from "@/components/master-data/department-dialog";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { activeLabel, requireMasterDataAccess } from "@/lib/master-data";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Departments" };

export default async function DepartmentsPage() {
  const t = await getT(); // English / Malay (lib/i18n)
  const { organization } = await requireMasterDataAccess();
  const supabase = await createClient();

  // Two queries at the same time: the departments, and the members (for the
  // "head of department" names and dropdown).
  const [{ data: departments }, { data: memberRows }] = await Promise.all([
    supabase
      .from("departments")
      .select("id, name, code, head_user_id, is_active")
      .eq("organization_id", organization.id)
      .order("name"),
    supabase
      .from("organization_members")
      .select("user_id, profile:profiles!organization_members_user_id_fkey(full_name, email)")
      .eq("organization_id", organization.id)
      .eq("status", "active"),
  ]);

  const members = (memberRows ?? [])
    .map((m) => ({ userId: m.user_id, name: m.profile?.full_name || m.profile?.email || t("Unknown") }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const nameOf = new Map(members.map((m) => [m.userId, m.name]));

  return (
    <div className="grid max-w-5xl gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("Departments")}</h1>
          <p className="text-muted-foreground">{t("Teams that assets can belong to, e.g. Finance or IT.")}</p>
        </div>
        <DepartmentDialog members={members} />
      </div>

      <Card>
        <CardContent>
          {departments?.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("Name")}</TableHead>
                  <TableHead>{t("Code")}</TableHead>
                  <TableHead>{t("Head")}</TableHead>
                  <TableHead>{t("Status")}</TableHead>
                  <TableHead className="text-right">{t("Actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {departments.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.name}</TableCell>
                    <TableCell className="font-mono text-xs">{d.code ?? "—"}</TableCell>
                    <TableCell>{d.head_user_id ? nameOf.get(d.head_user_id) : "—"}</TableCell>
                    <TableCell>
                      <Badge variant={d.is_active ? "secondary" : "outline"}>{t(activeLabel(d.is_active))}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-start justify-end gap-2">
                        <DepartmentDialog department={d} members={members} />
                        <DeleteButton action={deleteDepartment.bind(null, d.id)}
                          confirmMessage={t('Delete the department "{name}"?', { name: d.name })} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="py-8 text-center text-muted-foreground">{t("No departments yet. Add your first one.")}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
