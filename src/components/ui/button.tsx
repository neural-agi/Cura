import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const variants = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] px-4 py-2 text-sm font-semibold transition-shadow duration-[var(--motion-hover)] enabled:hover:shadow-[0_1px_3px_#17292326] focus-visible:outline-2 focus-visible:outline-offset-3 disabled:pointer-events-none disabled:border-[var(--line)] disabled:bg-[var(--pale)] disabled:text-[var(--muted)]",
  { variants: { variant: {
    default: "bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent-hover)]",
    outline: "border border-[var(--line-strong)] bg-[var(--paper)] text-[var(--pine)] hover:bg-[var(--pale)]",
    ghost: "text-[var(--pine)] hover:bg-[var(--pale)]",
  } }, defaultVariants: { variant: "default" } },
);

export function Button({ className, variant, asChild, ...props }: React.ComponentProps<"button"> & VariantProps<typeof variants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : "button";
  return <Component className={cn(variants({ variant, className }))} {...props} />;
}
