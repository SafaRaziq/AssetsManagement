"use client";

/**
 * "Tick all" box in the asset list header. It ticks or clears every row
 * checkbox that belongs to the same form (the row boxes use form="<formId>").
 */
export function SelectAllCheckbox({ formId }: { formId: string }) {
  return (
    <input
      type="checkbox"
      aria-label="Tick all assets on this page"
      className="size-4 accent-primary"
      onChange={(e) => {
        const boxes = document.querySelectorAll<HTMLInputElement>(`input[type=checkbox][form="${formId}"]`);
        boxes.forEach((box) => { box.checked = e.currentTarget.checked; });
      }}
    />
  );
}
