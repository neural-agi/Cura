// ReUI Two-sided Conversation with Preline Chat Bubbles metadata placement.
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Message({ align = "start", className, ...props }: ComponentProps<"div"> & { align?: "start" | "end" }) {
  return <div data-align={align} className={cn("message-row", className)} {...props} />;
}
export function MessageContent(props: ComponentProps<"div">) {
  return <div className="message-content" {...props} />;
}
export function Bubble(props: ComponentProps<"div">) {
  return <div className="bubble" {...props} />;
}
export function BubbleContent(props: ComponentProps<"p">) {
  return <p className="bubble-content" {...props} />;
}
