import { notFound } from "next/navigation";
import { updateOrganization } from "@/app/(app)/settings/organization/actions";
import { BrandColorForm } from "@/components/organization/brand-color-form";
import { OrganizationForm } from "@/components/organization/organization-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Company settings" };

export default async function OrganizationSettingsPage() {
  const t = await getT(); // English / Malay (lib/i18n)
  const { organization, role } = await requireOrg();
  // Only Administrators (can edit) and ICT Officers (read-only) may open this page.
  if (!can(role, "viewCompanySettings")) notFound();
  const editable = can(role, "manageOrganization");

  return (
    <div className="grid max-w-3xl gap-6">
      <h1 className="text-2xl font-semibold">{t("Company settings")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("General")}</CardTitle>
          <CardDescription>
            {t(editable ? "Administrators can change these settings." : "Only Administrators can change these settings.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OrganizationForm
            key={`${organization.id}-${organization.name}-${organization.currency}-${organization.asset_tag_prefix}`}
            action={updateOrganization}
            submitLabel="Save changes"
            readOnly={!editable}
            defaults={{
              name: organization.name,
              currency: organization.currency,
              assetTagPrefix: organization.asset_tag_prefix,
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("Login & landing page colour")}</CardTitle>
          <CardDescription>
            {t("The colour of the fractal glass design that everyone sees before logging in.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* No key here: after saving, the page reloads with the new colour, and a changing key
              would rebuild the form and hide the "Colour saved" message. */}
          <BrandColorForm defaultColor={organization.brand_color} readOnly={!editable} />
        </CardContent>
      </Card>
    </div>
  );
}
