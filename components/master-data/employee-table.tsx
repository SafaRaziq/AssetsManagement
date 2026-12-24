"use client";

import { useState } from "react";
import { ArrowDownUp, Search, X } from "lucide-react";
import { deleteEmployee } from "@/app/(app)/master-data/actions";
import { DeleteButton } from "@/components/master-data/delete-button";
import { EmployeeDialog } from "@/components/master-data/employee-dialog";
import type { UsedStaffNo } from "@/components/master-data/staff-no-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/i18n/language-provider";
import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/master-data/fields";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Option = { value: string; label: string };

/** The ways the list can be sorted (the select above the table). */
const SORTS = {
  "name-asc": "Name A–Z",
  "name-desc": "Name Z–A",
  "no-asc": "Staff no. (lowest first)",
  "no-desc": "Staff no. (highest first)",
} as const;
type SortKey = keyof typeof SORTS;

/** Compare staff numbers like people do: EMP-9 before EMP-10. No number = always last. */
function compareStaffNo(a: string | null, b: string | null, direction: 1 | -1) {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return direction * a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

export type EmployeeRow = {
  id: string;
  full_name: string;
  staff_no: string | null;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  department_id: string | null;
  location_id: string | null;
  user_id: string | null;
  is_active: boolean;
  department: { name: string } | null;
};

/**
 * The employee list with a search box. The page (server) loads every employee;
 * this component filters them in the browser while you type, so it is instant.
 * Search looks in: name, staff no., job title, department, e-mail and phone.
 * The list can be sorted by name or by staff number.
 */
export function EmployeeTable({ employees, locationPath, loginName, options }: {
  employees: EmployeeRow[];
  /** location id -> "Open office" */
  locationPath: Record<string, string>;
  /** login user id -> "Name (e-mail)" */
  loginName: Record<string, string>;
  options: { departments: Option[]; locations: Option[]; logins: Option[]; usedStaffNos: UsedStaffNo[] };
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("name-asc");
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  // A row matches when EVERY typed word appears somewhere in it ("ali finance" works).
  const shown = employees.filter((e) => {
    const text = [e.full_name, e.staff_no, e.job_title, e.department?.name, e.email, e.phone]
      .filter(Boolean).join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
  // Sort a copy (never change the list we were given).
  const sorted = [...shown].sort((a, b) => {
    if (sort === "no-asc") return compareStaffNo(a.staff_no, b.staff_no, 1);
    if (sort === "no-desc") return compareStaffNo(a.staff_no, b.staff_no, -1);
    const byName = a.full_name.localeCompare(b.full_name, undefined, { sensitivity: "base" });
    return sort === "name-desc" ? -byName : byName;
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search name, staff no., job title or department")}
            aria-label={t("Search employees")}
            className="pl-8"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <ArrowDownUp className="size-4" />
          <span className="sr-only sm:not-sr-only">{t("Sort")}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}
            className={`${selectClass} w-auto text-foreground`} aria-label={t("Sort employees")}>
            {Object.entries(SORTS).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
          </select>
        </label>
        {query && (
          <>
            <span className="text-sm text-muted-foreground">
              {t("{a} of {b} employees", { a: shown.length, b: employees.length })}
            </span>
            <Button size="sm" variant="ghost" onClick={() => setQuery("")}><X /> {t("Clear")}</Button>
          </>
        )}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("Name")}</TableHead>
            <TableHead>{t("Job title")}</TableHead>
            <TableHead>{t("Department")}</TableHead>
            <TableHead>{t("Location")}</TableHead>
            <TableHead>{t("Login")}</TableHead>
            <TableHead>{t("Status")}</TableHead>
            <TableHead className="text-right">{t("Actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((e) => (
            <TableRow key={e.id}>
              <TableCell>
                <div className="font-medium">{e.full_name}</div>
                <div className="text-xs text-muted-foreground">{[e.staff_no, e.email, e.phone].filter(Boolean).join(" · ")}</div>
              </TableCell>
              <TableCell>{e.job_title ?? "—"}</TableCell>
              <TableCell>{e.department?.name ?? "—"}</TableCell>
              <TableCell className="max-w-48 truncate">{locationPath[e.location_id ?? ""] ?? "—"}</TableCell>
              <TableCell className="max-w-48 truncate text-sm">{e.user_id ? loginName[e.user_id] : "—"}</TableCell>
              <TableCell>
                <Badge variant={e.is_active ? "secondary" : "outline"}>{t(e.is_active ? "Active" : "Inactive")}</Badge>
              </TableCell>
              <TableCell>
                <div className="flex items-start justify-end gap-2">
                  <EmployeeDialog employee={e} {...options} />
                  <DeleteButton action={deleteEmployee.bind(null, e.id)} confirmMessage={t("Delete {name}?", { name: e.full_name })} />
                </div>
              </TableCell>
            </TableRow>
          ))}
          {shown.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                {t('No employee matches "{q}".', { q: query })}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
