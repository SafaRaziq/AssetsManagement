"use client";

import { useT } from "@/components/i18n/language-provider";
import type { Vars } from "@/lib/i18n";

/**
 * Translates one text in any component, also in plain (non-async) Server
 * Components that cannot call getT():   <Tr>Available</Tr>
 * With a value:   <Tr vars={{ n: 3 }}>{"{n} photos"}</Tr>
 */
export function Tr({ children, vars }: { children: string; vars?: Vars }) {
  return useT()(children, vars);
}
