import * as React from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-11 w-full rounded-xl border-0 bg-bg px-3.5 text-[15px] text-text shadow-group outline-none transition-shadow focus:shadow-[0_0_0_2px_var(--accent)] aria-invalid:shadow-[0_0_0_2px_var(--danger)] disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      rows={3}
      className={cn(
        "w-full resize-y rounded-xl border-0 bg-bg px-3.5 py-2.5 text-[15px] text-text shadow-group outline-none transition-shadow focus:shadow-[0_0_0_2px_var(--accent)] aria-invalid:shadow-[0_0_0_2px_var(--danger)] disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-11 w-full appearance-none rounded-xl border-0 bg-bg bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' fill='none' stroke='%235b6175' stroke-width='2' stroke-linecap='round' viewBox='0 0 24 24'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E\")] bg-[length:12px] bg-[right_14px_center] bg-no-repeat px-3.5 pr-9 text-[15px] text-text shadow-group outline-none focus:shadow-[0_0_0_2px_var(--accent)] disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

/** Label + control + optional hint or error, wired up for screen readers. */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => React.ReactNode;
}) {
  const id = React.useId();
  const noteId = `${id}-note`;
  const note = error || hint;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="px-1 text-[13px] font-semibold text-muted">
        {label}
      </label>
      {children({ id, ...(note ? { "aria-describedby": noteId } : {}), ...(error ? { "aria-invalid": true } : {}) })}
      {note ? (
        <p id={noteId} className={cn("m-0 px-1 text-[13px]", error ? "text-danger" : "text-muted")}>
          {note}
        </p>
      ) : null}
    </div>
  );
}

/** A pill-shaped checkbox, used for picking roles. */
export function CheckChip({
  checked,
  onChange,
  disabled,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  // The hidden checkbox is a `peer` of the visible pill, so the keyboard
  // focus ring needs no :has() selector (Firefox crashed on :has(:focus-visible)).
  return (
    <label className={cn("inline-flex", disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer")}>
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-colors peer-focus-visible:ring-[3px] peer-focus-visible:ring-accent/40",
          checked ? "bg-accent-solid text-accent-fg" : "bg-fill text-text hover:bg-fill-strong",
        )}
      >
        {children}
      </span>
    </label>
  );
}

/** Apple-style segmented control (single choice). */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-[10px] bg-fill-strong p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-8 rounded-lg px-4 text-[13px] transition-[background-color,box-shadow]",
            o.value === value ? "bg-bg font-semibold shadow-[0_1px_3px_rgb(0_0_0/0.5),inset_0_1px_0_rgb(255_255_255/0.06)]" : "font-medium",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
