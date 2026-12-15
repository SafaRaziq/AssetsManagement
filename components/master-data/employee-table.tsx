"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";
import { deleteEmployee } from "@/app/(app)/master-data/actions";
import { DeleteButton } from "@/components/master-data/delete-button";
import { EmployeeDialog } from "@/components/master-data/employee-dialog";
import type { UsedStaffNo } from "@/components/master-data/staff-no-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Option = { value: string; label: string };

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
 */
export function EmployeeTable({ employees, locationPath, loginName, options }: {
  employees: EmployeeRow[];
  /** location id -> "Open office" */
  locationPath: Record<string, string>;
  /** login user id -> "Name (e-mail)" */
  loginName: Record<string, string>;
  options: { departments: Option[]; locations: Option[]; logins: Option[]; usedStaffNos: UsedStaffNo[] };
}) {
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  // A row matches when EVERY typed word appears somewhere in it ("ali finance" works).
  const shown = employees.filter((e) => {
    const text = [e.full_name, e.staff_no, e.job_title, e.department?.name, e.email, e.phone]
      .filter(Boolean).join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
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
            placeholder="Search name, staff no., job title or department"
            aria-label="Search employees"
            className="pl-8"
          />
        </div>
        {query && (
          <>
            <span className="text-sm text-muted-foreground">
              {shown.length} of {employees.length} employees
            </span>
            <Button size="sm" variant="ghost" onClick={() => setQuery("")}><X /> Clear</Button>
          </>
        )}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Job title</TableHead>
            <TableHead>Department</TableHead>
            <TableHead>Location</TableHead>
            <TableHead>Login</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((e) => (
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
                <Badge variant={e.is_active ? "secondary" : "outline"}>{e.is_active ? "Active" : "Inactive"}</Badge>
              </TableCell>
              <TableCell>
                <div className="flex items-start justify-end gap-2">
                  <EmployeeDialog employee={e} {...options} />
                  <DeleteButton action={deleteEmployee.bind(null, e.id)} confirmMessage={`Delete ${e.full_name}?`} />
                </div>
              </TableCell>
            </TableRow>
          ))}
          {shown.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                No employee matches &quot;{query}&quot;.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
