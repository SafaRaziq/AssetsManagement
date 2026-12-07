import { updateOrganization } from "@/app/(app)/settings/organization/actions";
import { OrganizationForm } from "@/components/organization/organization-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireOrg } from "@/lib/org";
import { can } from "@/lib/permissions";

export const metadata = { title: "Organization settings" };

export default async function OrganizationSettingsPage() {
  const { organization, role } = await requireOrg();
  const editable = can(role, "manageOrganization");

  return (
    <div className="grid max-w-2xl gap-6">
      <h1 className="text-2xl font-semibold">Organization settings</h1>
      <Card>
        <CardHeader>
          <CardTitle>General</CardTitle>
          <CardDescription>
            {editable ? "Owners and Admins can change these settings." : "Only Owners and Admins can change these settings."}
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
    </div>
  );
}
