"use client";

import { Check } from "lucide-react";
import { useActionState, useState } from "react";
import { updateBrandColor } from "@/app/(app)/settings/organization/actions";
import { FractalGlass } from "@/components/brand/fractal-glass";
import { FieldError, FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/components/i18n/language-provider";
import { Label } from "@/components/ui/label";
import { BRAND_PRESETS, brandStyle, normalizeBrandColor } from "@/lib/brand-color";
import { cn } from "@/lib/utils";

/**
 * Pick the colour of the fractal glass design. The preview on the right uses the
 * same <FractalGlass> as the real pages, so what you see is what you get.
 * The colour lives in React state while you try colours; "Save" stores it.
 */
export function BrandColorForm({ defaultColor, readOnly }: { defaultColor: string; readOnly?: boolean }) {
  const t = useT();
  const [state, formAction] = useActionState(updateBrandColor, undefined);
  const [color, setColor] = useState(normalizeBrandColor(defaultColor));
  // What is typed in the hex box (may be half-typed, e.g. "#25").
  const [typed, setTyped] = useState(color);

  function choose(value: string) {
    setColor(value);
    setTyped(value);
  }

  return (
    <form action={formAction} className="grid gap-6 md:grid-cols-2">
      <div className="grid content-start gap-4">
        <FormMessage state={state} />
        <input type="hidden" name="brandColor" value={color} />
        <fieldset disabled={readOnly} className="grid gap-4">
          <div className="grid gap-2">
            <Label>{t("Quick picks")}</Label>
            <div className="flex flex-wrap gap-2">
              {BRAND_PRESETS.map((p) => (
                <button key={p.value} type="button" title={p.name} aria-label={p.name} onClick={() => choose(p.value)}
                  style={{ backgroundColor: p.value }}
                  className="flex size-8 items-center justify-center rounded-full text-white ring-offset-2 ring-offset-background transition hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50">
                  {color === p.value && <Check className="size-4" />}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="brand-color-hex">{t("Or any colour")}</Label>
            <div className="flex gap-2">
              {/* The browser's own colour picker. */}
              <input type="color" aria-label={t("Colour picker")} value={color} onChange={(e) => choose(e.target.value)}
                className="h-9 w-12 cursor-pointer rounded-md border border-input bg-transparent p-1" />
              <Input id="brand-color-hex" value={typed} maxLength={7} className="font-mono uppercase"
                onChange={(e) => {
                  setTyped(e.target.value);
                  // Only use it once it is a complete colour.
                  if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) setColor(e.target.value.toLowerCase());
                }} />
            </div>
            <FieldError state={state} name="brandColor" />
          </div>
        </fieldset>
        {!readOnly && (
          <div className="flex gap-2">
            <SubmitButton pendingText="Saving…">Save colour</SubmitButton>
            <Button type="button" variant="ghost" onClick={() => choose(BRAND_PRESETS[0].value)}>{t("Reset")}</Button>
          </div>
        )}
      </div>

      {/* Live preview: a small login page. */}
      <div style={brandStyle(color)}
        className="brand-scope relative isolate flex min-h-56 items-center justify-center overflow-hidden rounded-xl border p-6">
        <FractalGlass />
        <div className="glass-panel grid w-full max-w-56 gap-2 rounded-xl p-4">
          <p className="text-sm font-semibold">{t("Log in")}</p>
          <div className="h-7 rounded-md border bg-background/60" />
          <div className="h-7 rounded-md border bg-background/60" />
          <div className={cn("flex h-7 items-center justify-center rounded-md bg-primary text-xs font-medium text-primary-foreground")}>
            {t("Log in")}
          </div>
        </div>
      </div>
    </form>
  );
}
