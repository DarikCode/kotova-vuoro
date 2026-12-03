import type * as React from "react";
import { cn } from "@/lib/utils";

/** A panel on the dark ground: hairline outline, lit softly from above. */
export function Group({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("overflow-hidden rounded-2xl bg-bg bg-(image:--panel-sheen) shadow-group", className)} {...props} />;
}

/** One row inside a Group; rows after the first get an inset separator. */
export function GroupRow({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "relative flex min-h-12 items-center gap-3 px-4 py-2.5 [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-0 [&+&]:before:left-4 [&+&]:before:h-px [&+&]:before:bg-line-soft",
        className,
      )}
      {...props}
    />
  );
}

/** Small grey heading above a group (13 px, semibold, secondary). */
export function SectionHeader({ className, ...props }: React.ComponentProps<"h2">) {
  return <h2 className={cn("m-0 px-1 text-[13px] font-semibold text-muted", className)} {...props} />;
}

/** Page title in the iOS large-title style, with an optional line under it. */
export function LargeTitle({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end gap-4">
      <div className="min-w-0">
        <h1 className="m-0 text-[28px] leading-[1.15] font-semibold tracking-[-0.02em]">{title}</h1>
        {subtitle ? <div className="mt-1 text-[15px] text-muted">{subtitle}</div> : null}
      </div>
      {actions ? <div className="ml-auto flex flex-wrap items-center gap-2.5">{actions}</div> : null}
    </header>
  );
}
