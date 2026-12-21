import "server-only";
import { cookies } from "next/headers";
import { isLang, LANG_COOKIE, makeT, type Lang, type TFunction } from "@/lib/i18n";

/** The language chosen with the BM / EN button (cookie), English when none. */
export async function getLang(): Promise<Lang> {
  const value = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(value) ? value : "en";
}

/** t() for Server Components and Server Actions:  const t = await getT(); */
export async function getT(): Promise<TFunction> {
  return makeT(await getLang());
}
