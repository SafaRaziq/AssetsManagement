"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/i18n/language-provider";

/** Opens the browser's print window (choose "Save as PDF" there for a PDF). */
export function PrintButton() {
  const t = useT();
  return (
    <Button variant="outline" onClick={() => window.print()}>
      <Printer /> {t("Print / PDF")}</Button>
  );
}
