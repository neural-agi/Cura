"use client";

import { ArrowUp } from "lucide-react";
import { useImperativeHandle, useLayoutEffect, useRef, type Ref } from "react";
import { RippleButton } from "./ui/animated-feedback";

// SmoothUI AI Prompt Input, limited to text, a bounded auto-resize and send.
export type PromptInputHandle = { focus: () => void };

export function PromptInput({ text, setText, ready, busy, submit, input }: {
  text: string; setText: (text: string) => void; ready: boolean; busy: boolean;
  submit: () => void; input: Ref<PromptInputHandle>;
}) {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(input, () => ({ focus: () => fieldRef.current?.focus() }), []);

  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.style.height = "auto";
    const height = field.scrollHeight;
    field.style.height = Math.min(height, 112) + "px";
    field.style.overflowY = height > 112 ? "auto" : "hidden";
  }, [text]);

  return <form className="prompt-form" onSubmit={(event) => { event.preventDefault(); submit(); }}>
    <label htmlFor="message" className="sr-only">Message</label>
    <textarea ref={fieldRef} id="message" name="message" rows={1} autoComplete="off" enterKeyHint="send"
      placeholder="Write a message…" maxLength={500} value={text} disabled={!ready}
      onChange={(event) => setText(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
        event.preventDefault();
        if (!event.repeat) event.currentTarget.form?.requestSubmit();
      }} />
    <RippleButton type="submit" aria-label="Send" disabled={!ready || busy || !text.trim()}>
      <ArrowUp size={18} strokeWidth={2.4} aria-hidden="true" />
    </RippleButton>
  </form>;
}
