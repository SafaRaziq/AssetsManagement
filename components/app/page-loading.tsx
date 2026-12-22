import { MorphLoader } from "@/components/app/morph-loader";
import { getT } from "@/lib/i18n/server";

/**
 * What a page shows while it is being prepared on the server: the morphing
 * shape and "Loading…". Used by the loading.tsx files: Next.js shows a
 * loading.tsx straight away when you click a link, and swaps in the real page
 * as soon as it is ready. It fades in after 0.15 s, so a fast page shows no flash.
 */
export async function PageLoading() {
  const t = await getT();
  return (
    <div role="status" className="morph-loader-appear flex min-h-[60vh] flex-col items-center justify-center gap-4">
      <MorphLoader size="lg" contained />
      <p className="text-sm text-muted-foreground">{t("Loading…")}</p>
    </div>
  );
}
