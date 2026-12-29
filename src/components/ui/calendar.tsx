"use client";

// shadcn Calendar (Radix variant), retaining DayPicker focus and selection.
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayPicker, getDefaultClassNames } from "react-day-picker";
import type { ComponentProps } from "react";
import "react-day-picker/style.css";

export function Calendar({ classNames, components, ...props }: ComponentProps<typeof DayPicker>) {
  return <DayPicker
    className="clinic-calendar"
    showOutsideDays
    classNames={{ ...getDefaultClassNames(), ...classNames }}
    components={{
      Chevron: ({ orientation, className, size }) => {
        const Icon = orientation === "left" ? ChevronLeft : ChevronRight;
        return <Icon className={className} size={size ?? 16} aria-hidden="true" />;
      },
      ...components,
    }}
    {...props}
  />;
}
