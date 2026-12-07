import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A static, illustrative "screenshot" of the asset register, built from plain
 * HTML + Tailwind (no real data, no database calls). It shows visitors what the
 * product looks like without needing an image file.
 */

// The five asset statuses used by the system, each with its own badge colour.
const statusStyles: Record<string, string> = {
  Available: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  "In Use": "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300",
  "Under Maintenance": "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  Lost: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
  Disposed: "bg-zinc-200 text-zinc-700 dark:bg-zinc-500/20 dark:text-zinc-300",
};

// Example rows covering different asset types (IT, vehicles, furniture, machinery).
const sampleAssets = [
  { tag: "IT-0001", name: "Dell Latitude 5440", category: "Laptop", holder: "Sarah K.", status: "In Use" },
  { tag: "VEH-0003", name: "Toyota Hilux 2.4", category: "Vehicle", holder: "Logistics", status: "Under Maintenance" },
  { tag: "FUR-0012", name: "Ergonomic office chair", category: "Furniture", holder: "—", status: "Available" },
  { tag: "MAC-0002", name: "Air compressor 50L", category: "Machinery", holder: "Workshop", status: "In Use" },
  { tag: "OFF-0007", name: "HP LaserJet Pro", category: "Office equipment", holder: "—", status: "Disposed" },
];

// Summary numbers shown above the table.
const stats = [
  { label: "Total assets", value: "1,248" },
  { label: "In use", value: "862" },
  { label: "Maintenance", value: "37" },
  { label: "Warranty expiring", value: "14" },
];

export function ProductPreview() {
  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-2xl shadow-black/5">
      {/* Fake browser window bar */}
      <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-3">
        <span className="size-3 rounded-full bg-rose-400" />
        <span className="size-3 rounded-full bg-amber-400" />
        <span className="size-3 rounded-full bg-emerald-400" />
        <span className="ml-3 text-xs text-muted-foreground">Assets · Asset register</span>
      </div>

      <div className="space-y-4 p-4 sm:p-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className="text-xl font-semibold tabular-nums">{s.value}</p>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm text-muted-foreground">
          <Search className="size-4" /> Search by tag, name or serial number…
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b">
                <th className="py-2 pr-4 font-medium">Tag</th>
                <th className="py-2 pr-4 font-medium">Name</th>
                <th className="hidden py-2 pr-4 font-medium sm:table-cell">Category</th>
                <th className="hidden py-2 pr-4 font-medium md:table-cell">Assigned to</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {sampleAssets.map((a) => (
                <tr key={a.tag} className="border-b last:border-0">
                  <td className="py-2.5 pr-4 font-mono text-xs">{a.tag}</td>
                  <td className="py-2.5 pr-4 font-medium">{a.name}</td>
                  <td className="hidden py-2.5 pr-4 text-muted-foreground sm:table-cell">{a.category}</td>
                  <td className="hidden py-2.5 pr-4 text-muted-foreground md:table-cell">{a.holder}</td>
                  <td className="py-2.5">
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", statusStyles[a.status])}>
                      {a.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
