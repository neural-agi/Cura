import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const variants = cva(
  "inline-flex min-h-10 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-3 disabled:pointer-events-none disabled:opacity-50",
  { variants: { variant: {
    default: "bg-[#21564b] text-white hover:bg-[#173f36]",
    outline: "border border-[#a9c6bd] bg-white text-[#254d43] hover:bg-[#e6f1ed]",
    ghost: "text-[#254d43] hover:bg-[#e6f1ed]",
  } }, defaultVariants: { variant: "default" } },
);

export function Button({ className, variant, asChild, ...props }: React.ComponentProps<"button"> & VariantProps<typeof variants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : "button";
  return <Component className={cn(variants({ variant, className }))} {...props} />;
}
