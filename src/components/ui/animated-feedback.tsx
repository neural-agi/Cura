"use client";

import { Check, Copy, Headset } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type ComponentProps } from "react";
import { toast } from "sonner";
import { Button } from "./button";

const selection = 0.17;
const feedback = 0.24;
const curve = [0.22, 1, 0.36, 1] as const;

// Motion Primitives Animated Background. Selection is owned by the controls.
export function AnimatedBackground({ active }: { active: boolean }) {
  const reduced = useReducedMotion();
  return active && <motion.span className="segment-bg" layoutId={reduced ? undefined : "slot-period"}
    transition={{ duration: reduced ? 0 : selection, ease: curve }} aria-hidden="true" />;
}

// SmoothUI Dot Morph Button. Only a persisted success displays the check mark.
export function DotMorph({ state }: { state: "pending" | "confirmed" }) {
  return <span className="dot-morph" data-state={state} aria-hidden="true">
    <span>
      {state === "confirmed" ? <Check size={13} strokeWidth={2.6} /> : <span className="pending-dot" />}
    </span>
  </span>;
}

export function DotMorphButton({ pending, children, ...props }: ComponentProps<typeof Button> & { pending: boolean }) {
  return <Button {...props}><DotMorph state="pending" />{pending ? "Confirming…" : children}</Button>;
}

// SmoothUI Button Copy, with Sonner announcements and a stable accessible name.
export function ButtonCopy({ value }: { value: string }) {
  const reduced = useReducedMotion();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success("Confirmation reference copied");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn’t copy the reference. Select and copy it manually.");
    }
  }

  return <button type="button" className="copy-button" aria-label="Copy confirmation reference" onClick={() => void copy()}>
    <AnimatePresence initial={false} mode="wait">
      <motion.span key={String(copied)} initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : feedback / 2 }}>
        {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      </motion.span>
    </AnimatePresence>
  </button>;
}

// Eldora badge composition. It enters with its message instead of playing a second effect.
export function HandoverBadge({ replied }: { replied: boolean }) {
  return <span className="handover-badge" data-status={replied ? "responded" : "requested"}>
    <Headset size={14} aria-hidden="true" /> {replied ? "Operator replied" : "Operator requested"}
  </span>;
}

// Magic UI Ripple Button. The visible wave originates at the click or key activation.
export function RippleButton({ children, onClick, ...props }: ComponentProps<"button">) {
  const reduced = useReducedMotion();
  const count = useRef(0);
  const [ripples, setRipples] = useState<{ key: number; x: number; y: number; size: number }[]>([]);
  const remove = useCallback((key: number) => setRipples((current) => current.filter((ripple) => ripple.key !== key)), []);
  return <button className="ripple-button" onClick={(event) => {
    if (!reduced) {
      const box = event.currentTarget.getBoundingClientRect();
      const size = Math.hypot(box.width, box.height);
      const x = event.detail === 0 ? box.width / 2 : event.clientX - box.left;
      const y = event.detail === 0 ? box.height / 2 : event.clientY - box.top;
      const key = ++count.current;
      setRipples((current) => [...current, { key, x, y, size }]);
    }
    onClick?.(event);
  }} {...props}>
    {children}
    <span className="ripple-layer" aria-hidden="true">
      {ripples.map(({ key, x, y, size }) => <motion.span className="ripple-wave" key={key}
        style={{ left: x - size / 2, top: y - size / 2, width: size, height: size }}
        initial={{ scale: 0, opacity: 0.28 }} animate={{ scale: 2, opacity: 0 }}
        transition={{ duration: feedback, ease: curve }} onAnimationComplete={() => remove(key)} />)}
    </span>
  </button>;
}
