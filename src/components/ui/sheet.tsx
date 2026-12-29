"use client";

// shadcn Sheet (Radix variant), with a bottom placement for mobile.
import { X } from "lucide-react";
import * as Primitive from "@radix-ui/react-dialog";
import type { ComponentProps } from "react";

export const Sheet = Primitive.Root;
export const SheetTrigger = Primitive.Trigger;
export const SheetTitle = Primitive.Title;
export const SheetDescription = Primitive.Description;

export function SheetContent({ children, ...props }: ComponentProps<typeof Primitive.Content>) {
  return <Primitive.Portal>
    <Primitive.Overlay className="sheet-overlay" />
    <Primitive.Content className="sheet-content" {...props}>
      {children}
      <Primitive.Close className="sheet-close" aria-label="Close panel"><X size={19} aria-hidden="true" /></Primitive.Close>
    </Primitive.Content>
  </Primitive.Portal>;
}
