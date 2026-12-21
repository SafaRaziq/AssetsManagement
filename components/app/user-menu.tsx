"use client";

import Link from "next/link";
import { useState } from "react";
import { LogOut, Settings, UserCog } from "lucide-react";
import { logout } from "@/app/(auth)/actions";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/components/i18n/language-provider";

export function initials(name: string, email: string) {
  const source = name.trim() || email;
  return source.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
}

/**
 * The profile button in the top-right corner of every logged-in page.
 * Menu: My profile, Company settings (Administrators + ICT Officers only), Log out.
 * "Log out" first asks "Are you sure?" in a pop-up, so nobody logs out by accident.
 */
export function UserMenu({ name, email, roleLabel, showCompanySettings }: {
  name: string; email: string; roleLabel: string; showCompanySettings: boolean;
}) {
  // Is the "Log out?" pop-up open?
  const [confirmLogout, setConfirmLogout] = useState(false);
  const t = useT();

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-auto gap-2 px-2 py-1">
            <Avatar className="size-8"><AvatarFallback>{initials(name, email)}</AvatarFallback></Avatar>
            <span className="hidden text-left text-sm leading-tight sm:block">
              <span className="block font-medium">{name || email}</span>
              <span className="block text-xs text-muted-foreground">{roleLabel}</span>
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="font-normal">
            <div className="font-medium">{name}</div>
            <div className="text-xs text-muted-foreground">{email}</div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/settings/profile"><UserCog /> {t("My profile")}</Link>
          </DropdownMenuItem>
          {showCompanySettings && (
            <DropdownMenuItem asChild>
              <Link href="/settings/organization"><Settings /> {t("Company settings")}</Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          {/* Opens the pop-up below instead of logging out straight away. */}
          <DropdownMenuItem onSelect={() => setConfirmLogout(true)}>
            <LogOut /> {t("Log out")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Second step: the user must confirm before the logout action runs. */}
      <Dialog open={confirmLogout} onOpenChange={setConfirmLogout}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("Log out?")}</DialogTitle>
            <DialogDescription>{t("You will need to log in again to use the system.")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t("Cancel")}</Button>
            </DialogClose>
            <form action={logout}>
              <Button type="submit" variant="destructive" className="w-full"><LogOut /> {t("Log out")}</Button>
            </form>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
