"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, FileUp, Upload, XCircle } from "lucide-react";
import { checkImport, runImport, type ImportResult } from "@/app/(app)/assets/import/actions";
import { MorphLoader } from "@/components/app/morph-loader";
import { useT } from "@/components/i18n/language-provider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ImportMessage } from "@/lib/asset-import";
import { cn } from "@/lib/utils";

/**
 * Steps 2 and 3 of the bulk import (page /assets/import):
 *   choose a file -> "Check file" (shows every row and its problems, saves nothing)
 *   -> "Import N assets" (only when no row has a problem) -> list of the new tags.
 * The File is kept in React state and sent with a FormData we build ourselves,
 * because a normal <form action> is reset by React after each action and the
 * user would have to choose the file again for step 3.
 */
export function ImportWizard() {
  const t = useT();
  const tm = (m: ImportMessage) => t(m.text, m.vars);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [step, setStep] = useState<"check" | "import" | null>(null);
  const [pending, startTransition] = useTransition();

  function send(action: typeof checkImport, which: "check" | "import") {
    if (!file) return;
    const data = new FormData();
    data.set("file", file);
    setStep(which);
    startTransition(async () => setResult(await action(data)));
  }

  const rows = result?.checked ?? [];
  const bad = rows.filter((r) => r.errors.length > 0).length;
  const good = rows.length - bad;

  // Finished: show what was created.
  if (result?.created) {
    return (
      <div className="grid gap-4">
        <Alert>
          <CheckCircle2 />
          <AlertDescription>{t("{n} assets imported.", { n: result.created.length })}</AlertDescription>
        </Alert>
        {(result.notices ?? []).map((n, i) => (
          <Alert key={i} variant="destructive"><AlertTriangle /><AlertDescription>{tm(n)}</AlertDescription></Alert>
        ))}
        <div className="max-h-80 overflow-y-auto rounded-lg border">
          <Table>
            <TableHeader><TableRow><TableHead>{t("Asset tag")}</TableHead><TableHead>{t("Name")}</TableHead></TableRow></TableHeader>
            <TableBody>
              {result.created.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-mono text-xs"><Link href={`/assets/${a.id}`} className="hover:underline">{a.asset_tag}</Link></TableCell>
                  <TableCell>{a.name}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild><Link href="/assets">{t("Open the asset list")}</Link></Button>
          <Button variant="outline" onClick={() => { setFile(null); setResult(null); }}>{t("Import another file")}</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input type="file" accept=".xlsx,.csv" className="max-w-sm" aria-label={t("File to import")}
          onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null); }} />
        <Button variant="outline" disabled={!file || pending} onClick={() => send(checkImport, "check")}>
          {pending && step === "check" ? <MorphLoader size="sm" tone="current" /> : <FileUp />} {t("Check file")}
        </Button>
      </div>

      {result?.error && (
        <Alert variant="destructive"><XCircle /><AlertDescription>{tm(result.error)}</AlertDescription></Alert>
      )}

      {rows.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge variant="secondary">{t("{n} rows", { n: rows.length })}</Badge>
            <Badge className="bg-emerald-600 text-white">{t("{n} ready", { n: good })}</Badge>
            {bad > 0 && <Badge variant="destructive">{t("{n} with problems", { n: bad })}</Badge>}
            <span className="text-muted-foreground">
              {bad > 0
                ? t("Fix the rows marked red in your file, then choose it again and press Check file.")
                : t("Everything looks good. Nothing is saved until you press Import.")}
            </span>
          </div>

          <div className="max-h-[28rem] overflow-auto rounded-lg border">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow>
                  <TableHead>{t("Line")}</TableHead>
                  <TableHead>{t("Name")}</TableHead>
                  <TableHead>{t("Category")}</TableHead>
                  <TableHead>{t("Brand / model")}</TableHead>
                  <TableHead>{t("Held by")}</TableHead>
                  <TableHead>{t("Location")}</TableHead>
                  <TableHead>{t("Check")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.line} className={cn(r.errors.length > 0 && "bg-destructive/5")}>
                    <TableCell className="tabular-nums text-muted-foreground">{r.line}</TableCell>
                    <TableCell className="font-medium">{r.values.name || "—"}</TableCell>
                    <TableCell>{r.values.category || "—"}</TableCell>
                    <TableCell>{[r.values.brand, r.values.model].filter(Boolean).join(" · ") || "—"}</TableCell>
                    <TableCell>{r.values.holder || "—"}</TableCell>
                    <TableCell>{r.values.location || "—"}</TableCell>
                    <TableCell className="min-w-64 whitespace-normal">
                      {r.errors.length === 0 && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="size-4" /> {t("Ready")}
                        </span>
                      )}
                      <ul className="grid gap-0.5 text-xs">
                        {r.errors.map((e, i) => <li key={i} className="text-destructive">• {tm(e)}</li>)}
                        {r.warnings.map((w, i) => <li key={`w${i}`} className="text-amber-700 dark:text-amber-400">• {tm(w)}</li>)}
                      </ul>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div>
            <Button disabled={bad > 0 || pending} onClick={() => {
              if (confirm(t("Import {n} assets now?", { n: good }))) send(runImport, "import");
            }}>
              {pending && step === "import" ? <MorphLoader size="sm" tone="current" /> : <Upload />} {t("Import {n} assets", { n: good })}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
