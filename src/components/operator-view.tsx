"use client";

import { useState, type FormEvent } from "react";
import { Button } from "./ui/button";
import { Timeline, TimelineContent, TimelineDate, TimelineHeader, TimelineIndicator, TimelineItem, TimelineSeparator, TimelineTitle } from "./ui/timeline";

type SupportRequest = { id: string; sessionId: string; status: "open" | "responded"; reason: string; createdAt: string };
type Overview = {
  requests: SupportRequest[];
  bookings: { sessionId: string; doctor: string; startsAt: string; status: string; version: number; referenceSuffix: string }[];
  auditLog: { id: number; event: string; outcome: string; createdAt: string; sessionId: string | null }[];
  conversations: { sessionId: string; lastMessage: string }[];
};
type LocalMessage = { id: number; role: string; body: string; createdAt: string };
const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Kolkata" });
const eventLabels: Record<string, string> = {
  "agent.collect_appointment_details": "Appointment request",
  "agent.clinic_information": "Clinic information",
  "agent.find_slots": "Availability search",
  "agent.request_operator": "Handover requested",
  "appointment.book": "Appointment booking",
  "appointment.cancel": "Appointment cancellation",
  "appointment.reschedule": "Appointment rescheduling",
  "appointment.confirmation": "Appointment confirmation",
  "operator.conversation": "Conversation opened",
  "operator.support": "Operator reply",
  "operator.logs": "Operator logs opened",
};
const roleLabels: Record<string, string> = { patient: "Test patient", assistant: "Automated reception", operator: "Test operator" };

async function call<T>(secret: string, path = "", data?: object): Promise<T> {
  const response = await fetch("/api/operator" + path, {
    cache: "no-store",
    headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" },
    ...(data ? { method: "POST", body: JSON.stringify(data) } : {}),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Operator request failed.");
  return result as T;
}

export function OperatorView() {
  const [secret, setSecret] = useState("");
  const [overview, setOverview] = useState<Overview>();
  const [thread, setThread] = useState<{ id: string; messages: LocalMessage[] }>();
  const [reply, setReply] = useState("");
  const [feedback, setFeedback] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const request = overview?.requests.find((item) => item.sessionId === thread?.id && item.status === "open");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setFeedback("");
    setFailure("");
    try { await action(); }
    catch (error) { setFailure(error instanceof Error ? error.message : "Operator request failed. Try again."); }
    finally { setBusy(false); }
  }

  async function openConversation(sessionId: string) {
    const data = await call<{ messages: LocalMessage[] }>(secret, "?session=" + encodeURIComponent(sessionId));
    setThread({ id: sessionId, messages: data.messages });
  }

  function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!request || !reply.trim()) return;
    void run(async () => {
      await call(secret, "", { requestId: request.id, text: reply });
      setReply("");
      setFeedback("Reply sent.");
      setOverview(await call<Overview>(secret));
      await openConversation(request.sessionId);
    });
  }

  return <>
    {!overview ? <form className="operator-section" onSubmit={(event) => {
      event.preventDefault();
      void run(async () => setOverview(await call<Overview>(secret)));
    }}>
      <label htmlFor="operator-secret">Operator access secret</label>
      <div className="operator-secret-form">
        <input id="operator-secret" name="operator-secret" type="password" autoComplete="off" maxLength={249} value={secret} onChange={(event) => setSecret(event.target.value)} required />
        <Button type="submit" disabled={busy}>Open operator tools</Button>
      </div>
    </form> : <>
      <div className="proposal-actions">
        <Button type="button" disabled={busy} onClick={() => void run(async () => setOverview(await call<Overview>(secret)))}>Refresh logs</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => {
          setSecret(""); setOverview(undefined); setThread(undefined); setReply(""); setFeedback(""); setFailure("");
        }}>Close operator tools</Button>
      </div>
      <section className="operator-section">
        <h2>Support requests</h2>
        {overview.requests.length === 0 && <p>No support requests yet.</p>}
        <ul>{overview.requests.map((item) => <li key={item.id}>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => void run(() => openConversation(item.sessionId))}>
            <span className="operator-state" data-state={item.status}>{item.reason} · {item.status}</span>
            <time dateTime={item.createdAt}>{dateTime.format(new Date(item.createdAt))}</time>
          </Button>
        </li>)}</ul>
      </section>
      {thread && <section className="operator-section" aria-labelledby="thread-title">
        <h2 id="thread-title">Selected conversation</h2>
        <p className="break-all text-xs">Session <code>{thread.id}</code></p>
        <ol className="operator-thread" tabIndex={0} aria-label="Selected conversation messages">{thread.messages.map((item) => <li key={item.id}>
          <strong>{roleLabels[item.role] ?? item.role}</strong>{item.body}
          <time dateTime={item.createdAt}>{dateTime.format(new Date(item.createdAt))} IST</time>
        </li>)}</ol>
        {request && <form onSubmit={sendReply} className="operator-reply">
          <label htmlFor="reply">Reply to test patient</label>
          <textarea id="reply" name="reply" rows={3} value={reply} maxLength={500} onChange={(event) => setReply(event.target.value)} />
          <Button type="submit" disabled={busy || !reply.trim()}>Send reply</Button>
        </form>}
      </section>}
      <details className="operator-section">
        <summary>Conversation log</summary>
        {overview.conversations.length === 0 && <p>No conversations yet.</p>}
        <ul>{overview.conversations.map((item) => <li key={item.sessionId}>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => void run(() => openConversation(item.sessionId))}>
            {dateTime.format(new Date(item.lastMessage))} · {item.sessionId.slice(0, 8)}
          </Button>
        </li>)}</ul>
      </details>
      <details className="operator-section">
        <summary>Booking log</summary>
        {overview.bookings.length === 0 && <p>No appointments yet.</p>}
        <ul className="operator-booking-list">{overview.bookings.map((item, index) => <li key={index}>
          <strong>{item.doctor}</strong>
          <time dateTime={item.startsAt}>{dateTime.format(new Date(item.startsAt))} IST</time>
          <small>{item.status === "booked" ? "Booked" : "Cancelled"} · v{item.version}<br /><code>…{item.referenceSuffix}</code></small>
        </li>)}</ul>
      </details>
      <details className="operator-section">
        <summary>Audit log</summary>
        {overview.auditLog.length === 0 && <p>No audit events yet.</p>}
        <Timeline>{overview.auditLog.map((event) => <TimelineItem key={event.id}>
          <TimelineHeader>
            <TimelineTitle>{eventLabels[event.event] ?? event.event.replaceAll(".", " ").replaceAll("_", " ")}</TimelineTitle>
            <TimelineDate dateTime={event.createdAt}>{dateTime.format(new Date(event.createdAt))} IST</TimelineDate>
          </TimelineHeader>
          <TimelineIndicator />
          <TimelineSeparator />
          <TimelineContent><strong>{event.outcome.replaceAll("_", " ")}</strong> <code>{event.event}</code></TimelineContent>
        </TimelineItem>)}</Timeline>
      </details>
    </>}
    {(busy || feedback) && <p className="my-2" role="status">{busy ? "Working…" : feedback}</p>}
    {failure && <p className="chat-error" role="alert">{failure}</p>}
  </>;
}
