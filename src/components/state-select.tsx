"use client";

import { STATE_NAMES } from "@/lib/indian-states";

// A dropdown of the 36 official state names, so GST (same state or other state) is always right.
// Works inside a plain <form> (reads by `name`) and as a controlled field (value + onChange).
// A state saved earlier with a spelling that is not on the list is still shown, so nothing is lost.
export default function StateSelect({
  name = "state",
  value,
  defaultValue,
  onChange,
  placeholder = "Select state",
  required,
  disabled,
  className,
}: {
  name?: string;
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const current = (value ?? defaultValue ?? "").trim();
  const unknown = current !== "" && !STATE_NAMES.includes(current);
  const controlled = value !== undefined;

  return (
    <select
      name={name}
      {...(controlled ? { value: value ?? "" } : { defaultValue: defaultValue ?? "" })}
      onChange={onChange}
      required={required}
      disabled={disabled}
      aria-label="State"
      className={className ?? "w-full border border-border bg-background text-foreground rounded-md p-2 text-xs"}
    >
      <option value="">{placeholder}</option>
      {unknown && <option value={current}>{current} (please choose from the list)</option>}
      {STATE_NAMES.map((s) => (
        <option key={s} value={s}>{s}</option>
      ))}
    </select>
  );
}
