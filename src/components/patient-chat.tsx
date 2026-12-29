"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { BookingCard, ChatMetadata } from "../chat-types";
import { welcomeMessage } from "../clinic";
import { Button } from "./ui/button";

type ChatMessage = {
  id: number;
  role: "assistant" | "patient" | "operator";
  body: string;
  metadata: ChatMetadata | null;
};
type ChatResponse = { messages?: ChatMessage[]; error?: string };
const starters = ["Book an appointment", "Clinic hours", "Doctor fees", "Talk to an operator"];

async function chatRequest(url: string, body?: object, signal?: AbortSignal): Promise<ChatResponse> {
  const response = await fetch(url, {
    ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
    signal, cache: "no-store",
  });
  const data: ChatResponse = await response.json();
  if (!response.ok && !data.error) throw new Error("Reception is unavailable. Please try again.");
  return data;
}

function AppointmentCard({ booking }: { booking: BookingCard }) {
  return <div className="appointment-card">
    <div className="appointment-caption">{booking.status === "cancelled" ? "Appointment cancelled" : "Appointment booked"}</div>
    <strong>{booking.doctor}</strong>
    <div>{booking.date} at {booking.time} IST</div>
    <div className="reference"><span>Confirmation reference</span><code>{booking.reference}</code></div>
  </div>;
}

function ConfirmationCard({ proposal, busy, decide }: {
  proposal: NonNullable<ChatMetadata["proposal"]>;
  busy: boolean;
  decide: (decision: "confirm" | "dismiss") => void;
}) {
  const label = { book: "Confirm booking", reschedule: "Confirm reschedule", cancel: "Confirm cancellation" }[proposal.action];
  return <div className="appointment-card">
    <strong>{proposal.doctor}</strong><div>{proposal.date} at {proposal.time} IST</div>
    <div className="proposal-actions">
      <Button type="button" disabled={busy} onClick={() => decide("confirm")}>{label}</Button>
      <Button type="button" variant="ghost" disabled={busy} onClick={() => decide("dismiss")}>Discard</Button>
    </div>
  </div>;
}

export function PatientChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const timeline = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLInputElement>(null);
  const initial = useRef<Promise<ChatResponse> | null>(null);
  const lastId = messages.at(-1)?.id;

  useEffect(() => {
    let active = true;
    initial.current ??= chatRequest("/api/session", {});
    void initial.current.then((data) => {
      if (!active) return;
      if (data.error) setError(data.error);
      if (data.messages) {
        setMessages(data.messages);
        setReady(true);
      }
    }).catch(() => { if (active) setError("Reception is unavailable. Reload this page to reconnect."); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!ready || busy) return;
    const controller = new AbortController();
    const interval = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void chatRequest("/api/chat", undefined, controller.signal).then((data) => {
        if (!controller.signal.aborted && data.messages) setMessages(data.messages);
      }).catch(() => { /* Interactive requests show connection failures. */ });
    }, 8_000);
    return () => { clearInterval(interval); controller.abort(); };
  }, [ready, busy]);

  useEffect(() => {
    const view = timeline.current;
    if (view) view.scrollTop = view.scrollHeight;
  }, [lastId]);

  async function send(url: string, payload: object, clearInput = false) {
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await chatRequest(url, payload);
      if (data.messages) setMessages(data.messages);
      if (data.error) setError(data.error);
      if (clearInput && !data.error) setText("");
    } catch {
      setError("Reception is unavailable. Please try again.");
    } finally {
      setBusy(false);
      if (clearInput) composer.current?.focus();
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (text.trim()) void send("/api/chat", { message: text }, true);
  }

  return <section className="chat" aria-labelledby="chat-title">
    <header className="chat-header">
      <span className="reception-mark" aria-hidden="true">✳</span>
      <div><h2 id="chat-title">Reception</h2><p>Appointments and clinic enquiries</p></div>
    </header>
    <div className="timeline" ref={timeline} role="log" aria-label="Conversation" aria-live="polite">
      <div className="bubble"><span className="sender">Reception</span><p>{welcomeMessage}</p></div>
      {messages.map((message) => <div key={message.id} className={"bubble " + (message.role === "assistant" ? "" : message.role)}>
        <span className="sender">{message.role === "patient" ? "You" : message.role === "operator" ? "Test operator" : "Reception"}</span>
        <p>{message.body}</p>
        {message.metadata?.booking && <AppointmentCard booking={message.metadata.booking} />}
        {message.metadata?.proposal && <ConfirmationCard proposal={message.metadata.proposal} busy={busy}
          decide={(decision) => void send("/api/chat/confirmation", { id: message.metadata?.proposal?.id, decision })} />}
      </div>)}
    </div>
    <div className="chat-controls">
      {messages.length === 0 && <div className="quick-actions" aria-label="Suggested messages">
        {starters.map((item) => <Button key={item} type="button" variant="outline" disabled={!ready || busy}
          onClick={() => void send("/api/chat", { message: item })}>{item}</Button>)}
      </div>}
      {error && <p className="chat-error" role="alert">{error} {!ready && <button type="button" onClick={() => window.location.reload()}>Reload</button>}</p>}
      {busy && <p className="chat-status" role="status">Reception is responding…</p>}
      {!ready && !error && <p className="chat-status" role="status">Connecting to reception…</p>}
      <form className="composer" onSubmit={submit}>
        <label htmlFor="message" className="sr-only">Message</label>
        <input ref={composer} id="message" name="message" autoComplete="off" maxLength={500} placeholder="Write a message…" value={text} onChange={(event) => setText(event.target.value)} disabled={!ready} />
        <Button type="submit" disabled={!ready || busy || !text.trim()}>Send</Button>
      </form>
    </div>
  </section>;
}
