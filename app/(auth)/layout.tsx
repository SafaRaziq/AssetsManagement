import { AuthShell } from "@/components/brand/auth-shell";
import { APP_NAME } from "@/lib/config";
import { getCompanyInfo } from "@/lib/org";

/** Shared layout for /login and /signup: fractal glass in the company colour (see AuthShell). */
export default async function AuthLayout({ children }: LayoutProps<"/">) {
  const company = await getCompanyInfo();
  return (
    <AuthShell companyName={company.name ?? APP_NAME} color={company.brandColor}>
      {children}
    </AuthShell>
  );
}
