"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useT } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/form";
import { cn } from "@/lib/utils";

/**
 * A form split into small steps ("1 What is it? → 2 Where → 3 Purchase → 4 Photo").
 *
 * How it works, simply:
 * - It is still ONE <form> with ONE Server Action. Every step is always in the
 *   page; the steps you are not on are only hidden, so everything you typed is
 *   sent when you press the button on the last step.
 * - "Next" first checks the fields of the step you are on (required, dates...)
 *   and shows the browser's message if something is missing.
 * - If the server sends back an error for a field, the form jumps to the step
 *   that has that field (each step lists its field names in `fields`).
 * - submitOnEveryStep: when EDITING, the Save button is on every step, so a
 *   small change does not need clicking through all the steps.
 */
export type FormStep = {
  title: string;
  description?: React.ReactNode;
  /** Names of the inputs in this step (used to jump to a step with an error). */
  fields?: string[];
  content: React.ReactNode;
  /** Leave the step out (e.g. "Assign" only when creating). */
  hidden?: boolean;
};

export function StepForm({ action, state, steps: allSteps, before, submit, cancel, submitOnEveryStep = false }: {
  action: (formData: FormData) => void;
  state: FormState;
  steps: FormStep[];
  /** Hidden inputs and the general message, shown above the steps. */
  before?: React.ReactNode;
  /** The submit button (a <SubmitButton>). */
  submit: React.ReactNode;
  /** Optional "Cancel" link. */
  cancel?: React.ReactNode;
  submitOnEveryStep?: boolean;
}) {
  const t = useT();
  const steps = allSteps.filter((s) => !s.hidden);
  const [current, setCurrent] = useState(0);
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const top = useRef<HTMLDivElement>(null);

  // A new answer from the server with field errors: go to the first step that has one.
  // (Updating state while rendering, when a value changed, is the React-approved way
  // to "react" to new props without an effect.)
  const [seenState, setSeenState] = useState(state);
  if (state !== seenState) {
    setSeenState(state);
    const withError = steps.findIndex((s) => s.fields?.some((f) => state?.fieldErrors?.[f]));
    if (withError >= 0) setCurrent(withError);
  }
  const step = Math.min(current, steps.length - 1);
  const last = step === steps.length - 1;

  /** The first input of a step that is not filled in correctly (or null). */
  function firstInvalid(index: number) {
    const panel = panels.current[index];
    if (!panel) return null;
    return [...panel.querySelectorAll<HTMLInputElement>("input, select, textarea")].find((el) => !el.checkValidity()) ?? null;
  }
  function goTo(index: number) {
    setCurrent(index);
    top.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  /** Move forward only when the step is OK; otherwise show the browser's message. */
  function next(toIndex = step + 1) {
    for (let i = step; i < toIndex; i++) {
      const bad = firstInvalid(i);
      if (bad) {
        if (i !== step) setCurrent(i);
        setTimeout(() => bad.reportValidity(), 0);
        return;
      }
    }
    goTo(toIndex);
  }

  return (
    <form
      action={action}
      noValidate // we check each step ourselves: the browser cannot point at a field in a hidden step
      className="grid gap-6"
      onSubmit={(e) => {
        // Enter pressed in a field before the last step: go to the next step instead.
        if (!last && !submitOnEveryStep) {
          e.preventDefault();
          next();
          return;
        }
        // Before sending: every step must be OK. Otherwise open the step with the problem.
        for (let i = 0; i < steps.length; i++) {
          const bad = firstInvalid(i);
          if (bad) {
            e.preventDefault();
            setCurrent(i);
            setTimeout(() => bad.reportValidity(), 0);
            return;
          }
        }
      }}
    >
      {/* Step list: number + title. Done steps get a tick; click one to go there. */}
      <div ref={top} className="scroll-mt-20">
        <ol className="flex flex-wrap gap-2" aria-label={t("Steps")}>
          {steps.map((s, i) => (
            <li key={s.title}>
              <button type="button" onClick={() => (i < step ? goTo(i) : next(i))} aria-current={i === step ? "step" : undefined}
                className={cn("flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors",
                  i === step ? "border-primary bg-primary text-primary-foreground"
                    : i < step ? "border-primary/40 bg-primary/5 text-foreground hover:bg-primary/10"
                      : "text-muted-foreground hover:bg-muted")}>
                <span className={cn("flex size-5 items-center justify-center rounded-full text-xs font-semibold",
                  i === step ? "bg-primary-foreground/20" : i < step ? "bg-primary text-primary-foreground" : "bg-muted")}>
                  {i < step ? <Check className="size-3" /> : i + 1}
                </span>
                {t(s.title)}
              </button>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs text-muted-foreground">{t("Step {n} of {total}", { n: step + 1, total: steps.length })}</p>
      </div>

      {before}

      <div className="rounded-xl border bg-card p-5 shadow-xs sm:p-6">
        {steps.map((s, i) => (
          // Hidden, not removed: the inputs of every step are sent with the form.
          <div key={s.title} ref={(el) => { panels.current[i] = el; }} hidden={i !== step} className="grid gap-5">
            <div>
              <h2 className="text-lg font-semibold">{t(s.title)}</h2>
              {s.description && <p className="text-sm text-muted-foreground">{s.description}</p>}
            </div>
            {s.content}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {step > 0 && (
          <Button type="button" variant="outline" onClick={() => goTo(step - 1)}><ArrowLeft /> {t("Back")}</Button>
        )}
        {!last && (
          <Button type="button" variant={submitOnEveryStep ? "outline" : "default"} onClick={() => next()}>
            {t("Next")} <ArrowRight />
          </Button>
        )}
        {(last || submitOnEveryStep) && submit}
        {cancel && <span className="ml-auto">{cancel}</span>}
      </div>
    </form>
  );
}
