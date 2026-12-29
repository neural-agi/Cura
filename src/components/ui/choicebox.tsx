"use client";

// Kibo UI Choicebox, using a labeled Radix radio inside each selectable field.
import * as RadioGroup from "@radix-ui/react-radio-group";
import { useId, type ComponentProps, type ReactNode } from "react";

export function Choicebox(props: ComponentProps<typeof RadioGroup.Root>) {
  return <RadioGroup.Root className="choicebox" {...props} />;
}

export function ChoiceboxItem({ value, title, description, children }: {
  value: string; title: string; description: string; children?: ReactNode;
}) {
  const id = useId();
  return <label className="choicebox-item" htmlFor={id}>
    <span className="choicebox-copy">
      <strong id={id + "-title"}>{title}</strong>
      <span id={id + "-description"}>{description}</span>
    </span>
    {children}
    <RadioGroup.Item id={id} value={value} className="choicebox-radio"
      aria-labelledby={id + "-title"} aria-describedby={id + "-description"}>
      <RadioGroup.Indicator className="choicebox-indicator" />
    </RadioGroup.Item>
  </label>;
}
