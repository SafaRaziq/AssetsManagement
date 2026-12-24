import { ChevronRight, MapPin } from "lucide-react";
import { deleteLocation } from "@/app/(app)/master-data/actions";
import { DeleteButton } from "@/components/master-data/delete-button";
import { LocationDialog } from "@/components/master-data/location-dialog";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { buildLocationTree } from "@/lib/locations";
import { activeLabel, requireMasterDataAccess } from "@/lib/master-data";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Locations" };

export default async function LocationsPage() {
  const t = await getT(); // English / Malay (lib/i18n)
  const { organization } = await requireMasterDataAccess();
  const supabase = await createClient();
  const { data } = await supabase
    .from("locations")
    .select("id, parent_id, name, address, is_active")
    .eq("organization_id", organization.id);

  // Flat list from the database -> tree order with depth (see lib/locations.ts).
  const tree = buildLocationTree(data ?? []);

  return (
    <div className="grid max-w-5xl gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("Locations")}</h1>
          <p className="text-muted-foreground">{t("Where assets are kept: Building → Floor → Room.")}</p>
        </div>
        <LocationDialog all={tree} />
      </div>

      <Card>
        <CardContent>
          {tree.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("Location")}</TableHead>
                  <TableHead>{t("Address")}</TableHead>
                  <TableHead>{t("Status")}</TableHead>
                  <TableHead className="text-right">{t("Actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tree.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell>
                      {/* Indent by depth so the tree shape is visible. */}
                      <span className="flex items-center gap-1.5" style={{ paddingLeft: `${l.depth * 1.5}rem` }}>
                        {l.depth === 0
                          ? <MapPin className="size-4 text-muted-foreground" />
                          : <ChevronRight className="size-4 text-muted-foreground" />}
                        <span className={l.depth === 0 ? "font-semibold" : "font-medium"}>{l.name}</span>
                        {l.childCount > 0 && <span className="text-xs text-muted-foreground">({l.childCount})</span>}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-64 truncate text-muted-foreground" title={l.address ?? ""}>
                      {l.address ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={l.is_active ? "secondary" : "outline"}>{t(activeLabel(l.is_active))}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-start justify-end gap-2">
                        <LocationDialog all={tree} defaultParentId={l.id} triggerLabel="Add inside" />
                        <LocationDialog all={tree} location={l} />
                        <DeleteButton action={deleteLocation.bind(null, l.id)}
                          confirmMessage={t('Delete the location "{name}"?', { name: l.path })} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="py-8 text-center text-muted-foreground">
              {t("No locations yet. Start with a building or site, then add floors and rooms inside it.")}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
