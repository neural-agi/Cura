"use client";

import { CircleCheck, CircleX } from "lucide-react";
import { Toaster as Sonner } from "sonner";
import type { CSSProperties } from "react";

export function Toaster() {
  return <Sonner theme="light" position="top-right" closeButton
    containerAriaLabel="Reception notifications"
    icons={{ success: <CircleCheck size={17} aria-hidden="true" />, error: <CircleX size={17} aria-hidden="true" /> }}
    style={{
      "--normal-bg": "var(--paper)", "--normal-text": "var(--ink)",
      "--normal-border": "var(--line)", "--border-radius": "var(--radius-control)",
    } as CSSProperties}
  />;
}
