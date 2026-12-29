"use client";

// shadcn Popover (Radix variant).
import * as Primitive from "@radix-ui/react-popover";
import type { ComponentProps } from "react";

export const Popover = Primitive.Root;
export const PopoverTrigger = Primitive.Trigger;

export function PopoverContent({ align = "start", sideOffset = 8, ...props }: ComponentProps<typeof Primitive.Content>) {
  return <Primitive.Portal>
    <Primitive.Content className="date-popover" align={align} sideOffset={sideOffset} collisionPadding={12} {...props} />
  </Primitive.Portal>;
}
