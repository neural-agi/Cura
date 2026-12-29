"use client";

// ReUI Message Scroller 1 / shadcn message-scroller. See docs/m7/COMPONENTS.md.
import { MessageScroller as Primitive } from "@shadcn/react/message-scroller";
import { ArrowDown } from "lucide-react";
import { useReducedMotion } from "motion/react";

export const MessageScrollerProvider = Primitive.Provider;
export const MessageScroller = Primitive.Root;
export const MessageScrollerViewport = Primitive.Viewport;
export const MessageScrollerContent = Primitive.Content;
export const MessageScrollerItem = Primitive.Item;

export function MessageScrollerButton() {
  const reduced = useReducedMotion();
  return <Primitive.Button className="chat-jump" direction="end" behavior={reduced ? "instant" : "smooth"}>
    <ArrowDown size={15} aria-hidden="true" /> Latest messages
  </Primitive.Button>;
}
