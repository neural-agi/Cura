"use client";

import { Check, Copy, Headset } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Children, useCallback, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "./button";

// Motion Primitives Animated Background. Selection is owned by the controls.
export function AnimatedBackground({ active }: { active: boolean }) {
  const reduced = useReducedMotion();
  return active && <motion.span className="segment-bg" layoutId={reduced ? undefined : "slot-period"}
    transition={{ duration: reduced ? 0 : 0.18 }} aria-hidden="true" />;
}

// Motion Primitives Animated Group, limited to the incoming slot choices.
export function AnimatedGroup({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  return <motion.div className="slot-grid" initial={reduced ? false : "hidden"} animate="visible"
    variants={{ visible: { transition: { staggerChildren: reduced ? 0 : 0.025 } } }}>
    {Children.map(children, (child) => <motion.div variants={{
      hidden: { opacity: 0, y: 4 }, visible: { opacity: 1, y: 0, transition: { duration: 0.16 } },
    }}>{child}</motion.div>)}
  </motion.div>;
}

// Motion Primitives Text Shimmer. One pass, with a readable text fallback.
export function TextShimmer({ children }: { children: string }) {
  const reduced = useReducedMotion();
  return <motion.span className={reduced ? undefined : "text-shimmer"}
    initial={reduced ? false : { backgroundPosition: "100% center" }}
    animate={reduced ? undefined : { backgroundPosition: "0% center" }}
    transition={{ duration: 1.3 }}>{children}</motion.span>;
}

// SmoothUI Dot Morph Button. Only a persisted success displays the check mark.
export function DotMorph({ state }: { state: "pending" | "confirmed" }) {
  const reduced = useReducedMotion();
  return <span className="dot-morph" data-state={state} aria-hidden="true">
    <motion.span initial={false}
      animate={{ scale: state === "pending" && !reduced ? [0.8, 1.18, 1] : 1 }}
      transition={{ duration: reduced ? 0 : 0.25 }}>
      {state === "confirmed" ? <Check size={13} strokeWidth={2.6} /> : <span className="pending-dot" />}
    </motion.span>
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
        animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : 0.13 }}>
        {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      </motion.span>
    </AnimatePresence>
  </button>;
}

// Eldora Animated Badge, with a finite entrance tied to the support transition.
export function AnimatedBadge({ replied, animate }: { replied: boolean; animate: boolean }) {
  const reduced = useReducedMotion();
  return <motion.span className="handover-badge" data-status={replied ? "responded" : "requested"}
    initial={reduced || !animate ? false : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
    transition={{ duration: reduced ? 0 : 0.22 }}>
    <Headset size={14} aria-hidden="true" /> {replied ? "Operator replied" : "Operator requested"}
  </motion.span>;
}

// Magic UI Ripple Button. The visible wave originates at the click or key activation.
export function RippleButton({ children, onClick, ...props }: ComponentProps<"button">) {
  const reduced = useReducedMotion();
  const id = useId();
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
      {ripples.map(({ key, x, y, size }) => <motion.span className="ripple-wave" key={id + key}
        style={{ left: x - size / 2, top: y - size / 2, width: size, height: size }}
        initial={{ scale: 0, opacity: 0.4 }} animate={{ scale: 2, opacity: 0 }}
        transition={{ duration: 0.38, ease: "easeOut" }} onAnimationComplete={() => remove(key)} />)}
    </span>
  </button>;
}
