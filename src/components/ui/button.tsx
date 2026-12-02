import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

/**
 * Buttons follow the approved design: one filled button per area; the rest
 * are tinted, gray or plain. Destructive actions use red.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full font-semibold whitespace-nowrap select-none transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.98] outline-none focus-visible:ring-[3px] focus-visible:ring-accent/40 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        filled: "bg-accent text-accent-fg shadow-button hover:bg-accent-hover",
        tinted: "bg-accent-soft text-accent hover:bg-accent-soft-2",
        gray: "bg-fill text-text font-medium hover:bg-fill-strong",
        plain: "bg-transparent text-accent font-medium hover:bg-accent-soft",
        destructive: "bg-danger text-white shadow-[0_1px_2px_rgb(215_0_21/0.35)] hover:brightness-95",
        "destructive-tinted": "bg-danger-soft text-danger hover:brightness-[0.97]",
      },
      size: {
        sm: "h-8 px-3.5 text-[13px] [&_svg:not([class*='size-'])]:size-3.5",
        md: "h-10 px-[18px] text-sm [&_svg:not([class*='size-'])]:size-4",
        lg: "h-[50px] px-6 text-[17px] [&_svg:not([class*='size-'])]:size-[18px]",
        icon: "size-9 [&_svg:not([class*='size-'])]:size-4",
        "icon-sm": "size-8 [&_svg:not([class*='size-'])]:size-3.5",
      },
    },
    defaultVariants: { variant: "filled", size: "md" },
  },
);

type ButtonProps = React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

function Button({ className, variant, size, asChild = false, type, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      {...(asChild ? {} : { type: type ?? "button" })}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export { Button, buttonVariants };
