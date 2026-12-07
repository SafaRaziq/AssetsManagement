"use client";

import Link from "next/link";
import { Building2, Check, ChevronsUpDown, Plus } from "lucide-react";
import { switchOrganization } from "@/app/(app)/actions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABELS } from "@/lib/permissions";
import type { OrgRole } from "@/lib/types";

type Props = {
  current: { id: string; name: string };
  memberships: { role: OrgRole; organization: { id: string; name: string } }[];
};

/** Lets a user who belongs to several companies switch between them. */
export function OrgSwitcher({ current, memberships }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="w-full justify-between">
          <span className="flex min-w-0 items-center gap-2">
            <Building2 />
            <span className="truncate">{current.name}</span>
          </span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64" align="start">
        <DropdownMenuLabel>Organizations</DropdownMenuLabel>
        {memberships.map((m) => (
          <form key={m.organization.id} action={switchOrganization}>
            <input type="hidden" name="organizationId" value={m.organization.id} />
            <DropdownMenuItem asChild>
              <button type="submit" className="w-full">
                <span className="flex-1 truncate text-left">{m.organization.name}</span>
                <span className="text-xs text-muted-foreground">{ROLE_LABELS[m.role]}</span>
                {m.organization.id === current.id && <Check />}
              </button>
            </DropdownMenuItem>
          </form>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/onboarding"><Plus /> Create organization</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
