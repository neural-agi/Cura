"use client";

import { useState, type FormEvent } from "react";
import { Button } from "./ui/button";
import { Timeline, TimelineContent, TimelineDate, TimelineHeader, TimelineIndicator, TimelineItem, TimelineSeparator, TimelineTitle } from "./ui/timeline";

type SupportRequest = { id: string; sessionId: string; status: "open" | "responded"; reason: string; createdAt: string };
type Overview = {
  requests: SupportRequest[];
  bookings: { sessionId: string; doctor: string; startsAt: string; status: string; version: number }[];
  auditLog: { id: number; event: string; outcome: string; createdAt: string; sessionId: string | null }[];
  conversations: { sessionId: string; lastMessage: string }[];
};
type LocalMessage = { id: number; role: string; body: string };
const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Kolkata" });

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
  const [busy, setBusy] = useState(false);
  const request = overview?.requests.find((item) => item.sessionId === thread?.id && item.status === "open");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setFeedback("");
    try { await action(); }
    catch (error) { setFeedback(error instanceof Error ? error.message : "Operator request failed."); }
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
        <input id="operator-secret" type="password" autoComplete="off" maxLength={249} value={secret} onChange={(event) => setSecret(event.target.value)} required />
        <Button type="submit" disabled={busy}>Open operator tools</Button>
      </div>
    </form> : <>
      <div className="proposal-actions">
        <Button type="button" disabled={busy} onClick={() => void run(async () => setOverview(await call<Overview>(secret)))}>Refresh logs</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => {
          setSecret(""); setOverview(undefined); setThread(undefined); setReply(""); setFeedback("");
        }}>Close operator tools</Button>
      </div>
      <section className="operator-section">
        <h2>Support requests</h2>
        {overview.requests.length === 0 && <p>No support requests yet.</p>}
        <ul>{overview.requests.map((item) => <li key={item.id}>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => void run(() => openConversation(item.sessionId))}>
            {item.reason} · {item.status} · {dateTime.format(new Date(item.createdAt))}
          </Button>
        </li>)}</ul>
      </section>
      {thread && <section className="operator-section" aria-labelledby="thread-title">
        <h2 id="thread-title">Selected conversation</h2>
        <p className="break-all text-xs">{thread.id}</p>
        <ol className="operator-thread">{thread.messages.map((item) => <li key={item.id}><strong>{item.role}</strong> {item.body}</li>)}</ol>
        {request && <form onSubmit={sendReply} className="operator-reply">
          <label htmlFor="reply">Reply to test patient</label>
          <textarea id="reply" rows={3} value={reply} maxLength={500} onChange={(event) => setReply(event.target.value)} />
          <Button type="submit" disabled={busy || !reply.trim()}>Send reply</Button>
        </form>}
      </section>}
      <details className="operator-section">
        <summary>Conversation log</summary>
        <ul>{overview.conversations.map((item) => <li key={item.sessionId}>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => void run(() => openConversation(item.sessionId))}>
            {dateTime.format(new Date(item.lastMessage))} · {item.sessionId.slice(0, 8)}
          </Button>
        </li>)}</ul>
      </details>
      <details className="operator-section">
        <summary>Booking log</summary>
        <ul>{overview.bookings.map((item, index) => <li key={index}>
          {dateTime.format(new Date(item.startsAt))} IST · {item.doctor} · {item.status} · revision {item.version}
        </li>)}</ul>
      </details>
      <details className="operator-section">
        <summary>Audit log</summary>
        {overview.auditLog.length === 0 && <p>No audit events yet.</p>}
        <Timeline>{overview.auditLog.map((event) => <TimelineItem key={event.id}>
          <TimelineHeader>
            <TimelineTitle>{event.event}</TimelineTitle>
            <TimelineDate dateTime={event.createdAt}>{dateTime.format(new Date(event.createdAt))} IST</TimelineDate>
          </TimelineHeader>
          <TimelineIndicator />
          <TimelineSeparator />
          <TimelineContent>{event.outcome}</TimelineContent>
        </TimelineItem>)}</Timeline>
      </details>
    </>}
    {feedback && <p className="my-2" role="status">{feedback}</p>}
  </>;
}
