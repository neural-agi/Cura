"use client";

import { CalendarCheck, CalendarDays, Clock3, Headset, Info, Stethoscope } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { BookingCard, ChatMetadata } from "@/chat-types";
import { clinic, welcomeMessage } from "@/clinic";
import { ClinicDetails } from "./clinic-details";
import { PromptInput, type PromptInputHandle } from "./prompt-input";
import { ScheduleVisit } from "./schedule-visit";
import { AnimatedBadge, ButtonCopy, DotMorph, DotMorphButton, TextShimmer } from "./ui/animated-feedback";
import { Button } from "./ui/button";
import { Bubble, BubbleContent, Message, MessageContent } from "./ui/message";
import {
  MessageScroller, MessageScrollerButton, MessageScrollerContent, MessageScrollerItem,
  MessageScrollerProvider, MessageScrollerViewport,
} from "./ui/message-scroller";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "./ui/sheet";
import { Toaster } from "./ui/sonner";

type ChatMessage = {
  id: number;
  role: "assistant" | "patient" | "operator";
  body: string;
  metadata: ChatMetadata | null;
  createdAt: string;
};
type ChatResponse = { messages?: ChatMessage[]; error?: string };
type RequestKind = "message" | "availability" | "confirm" | "dismiss";
type ActiveRequest = { kind: RequestKind; proposalId?: string };
const starters = [
  { text: "Book an appointment", icon: CalendarDays },
  { text: "Clinic hours", icon: Clock3 },
  { text: "Doctor fees", icon: Stethoscope },
  { text: "Talk to an operator", icon: Headset },
];
const clock = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: clinic.timezone });
const waitingText: Record<RequestKind, string> = {
  message: "Reception is responding…",
  availability: "Checking clinic availability…",
  confirm: "Saving your appointment update…",
  dismiss: "Discarding the proposal…",
};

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
  const cancelled = booking.status === "cancelled";
  return <div className="appointment-card">
    <div className="appointment-caption">
      {cancelled ? <CalendarDays size={15} aria-hidden="true" /> : <DotMorph state="confirmed" />}
      {cancelled ? "Appointment cancelled" : "Appointment booked"}
    </div>
    <strong>{booking.doctor}</strong>
    <div>{booking.date} at {booking.time} IST</div>
    <div className="reference">
      <span>Confirmation reference</span>
      <div className="reference-value"><code>{booking.reference}</code><ButtonCopy value={booking.reference} /></div>
    </div>
  </div>;
}

function ConfirmationCard({ proposal, busy, confirming, decide }: {
  proposal: NonNullable<ChatMetadata["proposal"]>;
  busy: boolean;
  confirming: boolean;
  decide: (decision: "confirm" | "dismiss") => void;
}) {
  const label = { book: "Confirm booking", reschedule: "Confirm reschedule", cancel: "Confirm cancellation" }[proposal.action];
  return <div className="appointment-card">
    <div className="appointment-caption">Pending your confirmation</div>
    <strong>{proposal.doctor}</strong><div>{proposal.date} at {proposal.time} IST</div>
    <div className="proposal-actions">
      <DotMorphButton pending={confirming} type="button" disabled={busy} onClick={() => decide("confirm")}>{label}</DotMorphButton>
      <Button type="button" variant="ghost" disabled={busy} onClick={() => decide("dismiss")}>Discard</Button>
    </div>
  </div>;
}

function ChatBubble({ role, body, createdAt, children }: Pick<ChatMessage, "role" | "body"> & {
  createdAt?: string; children?: React.ReactNode;
}) {
  const patient = role === "patient";
  const name = patient ? "You" : role === "operator" ? "Test operator" : "Reception";
  return <Message align={patient ? "end" : "start"} data-role={role}>
    {!patient && <span className="message-avatar" aria-hidden="true">{role === "operator" ? <Headset size={16} /> : <ClinicMark />}</span>}
    <MessageContent>
      <span className="sender">{name}</span>
      <Bubble><BubbleContent>{body}</BubbleContent>{children}</Bubble>
      {createdAt && <time className="message-time" dateTime={createdAt}>{clock.format(new Date(createdAt))} IST</time>}
    </MessageContent>
  </Message>;
}

export function ClinicMark() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 2.75v18.5M2.75 12h18.5M5.45 5.45l13.1 13.1m0-13.1-13.1 13.1" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" />
  </svg>;
}

export function PatientChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState<ActiveRequest>();
  const [error, setError] = useState("");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const submitting = useRef(false);
  const composer = useRef<PromptInputHandle>(null);
  const initial = useRef<Promise<ChatResponse> | null>(null);
  const [initialMessageId, setInitialMessageId] = useState(0);
  const busy = Boolean(active);

  useEffect(() => {
    let mounted = true;
    initial.current ??= chatRequest("/api/session", {});
    void initial.current.then((data) => {
      if (!mounted) return;
      if (data.error) setError(data.error);
      if (data.messages) {
        setInitialMessageId(data.messages.at(-1)?.id ?? 0);
        setMessages(data.messages);
        setReady(true);
      }
    }).catch(() => { if (mounted) setError("Reception is unavailable. Reload this page to reconnect."); });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!ready || busy) return;
    const controller = new AbortController();
    let polling = false;
    const interval = setInterval(() => {
      if (polling || submitting.current || document.visibilityState !== "visible") return;
      polling = true;
      void chatRequest("/api/chat", undefined, controller.signal).then((data) => {
        if (!controller.signal.aborted && !submitting.current && data.messages) setMessages(data.messages);
      }).catch(() => { /* Interactive requests show connection failures. */ }).finally(() => { polling = false; });
    }, 8_000);
    return () => { clearInterval(interval); controller.abort(); };
  }, [ready, busy]);

  async function send(url: string, payload: object, request: ActiveRequest): Promise<ChatResponse | undefined> {
    if (!ready || submitting.current) return;
    submitting.current = true;
    setActive(request);
    setError("");
    try {
      const data = await chatRequest(url, payload);
      if (data.messages) setMessages(data.messages);
      if (data.error) { setError(data.error); return; }
      if (!data.messages) throw new Error("Missing conversation");
      return data;
    } catch {
      setError("Reception is unavailable. Please try again.");
    } finally {
      submitting.current = false;
      setActive(undefined);
    }
  }

  async function sendText(message: string, fromComposer = false) {
    if (!message.trim() || submitting.current) return;
    const result = await send("/api/chat", { message }, { kind: "message" });
    if (fromComposer) {
      if (result) setText((current) => current === message ? "" : current);
      composer.current?.focus();
    }
    return result;
  }

  async function decide(id: string, decision: "confirm" | "dismiss") {
    const result = await send("/api/chat/confirmation", { id, decision }, { kind: decision, proposalId: id });
    if (!result) return;
    const booking = result.messages?.at(-1)?.metadata?.booking;
    if (booking) toast.success(booking.status === "cancelled" ? "Cancellation saved" : "Appointment update saved");
    if (decision === "dismiss") toast.success("Proposal discarded");
    composer.current?.focus();
  }

  const scheduleProps = {
    ready, busy,
    checkAvailability: async (message: string) => {
      const result = await send("/api/chat", { message }, { kind: "availability" });
      return result?.messages?.at(-1)?.metadata?.availability;
    },
    startBooking: async (message: string) => {
      const result = await sendText(message);
      if (!result) return false;
      setScheduleOpen(false);
      return true;
    },
  };

  return <div className="reception-grid">
    <div className="mobile-tools">
      <Sheet open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <SheetTrigger asChild><Button variant="outline"><CalendarDays size={16} aria-hidden="true" /> Find a visit</Button></SheetTrigger>
        <SheetContent>
          <SheetTitle>Find a visit</SheetTitle>
          <SheetDescription>Choose a doctor and check open times in IST.</SheetDescription>
          <ScheduleVisit {...scheduleProps} />
        </SheetContent>
      </Sheet>
      <Sheet>
        <SheetTrigger asChild><Button variant="outline"><Info size={16} aria-hidden="true" /> Clinic details</Button></SheetTrigger>
        <SheetContent>
          <SheetTitle>Clinic details</SheetTitle>
          <SheetDescription>Information for the fictional Paperfern Clinic.</SheetDescription>
          <ClinicDetails />
        </SheetContent>
      </Sheet>
    </div>
    <section className="chat" aria-labelledby="chat-title">
      <header className="chat-header">
        <span className="reception-mark"><ClinicMark /></span>
        <div><h2 id="chat-title">Reception</h2><p>Appointments and clinic enquiries</p></div>
      </header>
      <MessageScrollerProvider autoScroll defaultScrollPosition="end" scrollEdgeThreshold={24}>
        <MessageScroller className="chat-scroller">
          <MessageScrollerViewport className="chat-viewport" aria-label="Reception transcript">
            <MessageScrollerContent className="chat-messages" aria-label="Conversation">
              <MessageScrollerItem messageId="welcome">
                <ChatBubble role="assistant" body={welcomeMessage} />
              </MessageScrollerItem>
              {messages.map(({ id, role, body, metadata, createdAt }) => <MessageScrollerItem key={id} messageId={String(id)}>
                <ChatBubble role={role} body={body} createdAt={createdAt}>
                  {metadata?.booking && <AppointmentCard booking={metadata.booking} />}
                  {metadata?.proposal && <ConfirmationCard proposal={metadata.proposal} busy={busy}
                    confirming={active?.kind === "confirm" && active.proposalId === metadata.proposal.id}
                    decide={(decision) => void decide(metadata.proposal!.id, decision)} />}
                  {(role === "operator" || metadata?.handover === "requested") &&
                    <AnimatedBadge replied={role === "operator"} animate={id > initialMessageId} />}
                </ChatBubble>
              </MessageScrollerItem>)}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>
      <div className="chat-controls">
        {messages.length === 0 && <div className="quick-actions" aria-label="Suggested messages">
          {starters.map(({ text: label, icon: Icon }) => <Button key={label} type="button" variant="outline" disabled={!ready || busy}
            onClick={() => void sendText(label)}><Icon size={15} aria-hidden="true" />{label}</Button>)}
        </div>}
        {error && <p className="chat-error" role="alert">{error} {!ready && <button type="button" onClick={() => window.location.reload()}>Reload</button>}</p>}
        {active && <p className="chat-status" role="status"><span className="status-dot" aria-hidden="true" /><TextShimmer>{waitingText[active.kind]}</TextShimmer></p>}
        {!ready && !error && <p className="chat-status" role="status">Connecting to reception…</p>}
        <PromptInput text={text} setText={setText} ready={ready} busy={busy} input={composer} submit={() => void sendText(text, true)} />
      </div>
    </section>
    <aside className="right-rail" aria-label="Appointments and clinic details">
      <section className="schedule-panel" aria-labelledby="schedule-title">
        <header className="panel-heading"><CalendarCheck size={21} aria-hidden="true" />
          <div><h2 id="schedule-title">Find a visit</h2><p>Check open appointment times.</p></div>
        </header>
        <ScheduleVisit {...scheduleProps} />
      </section>
      <section className="clinic-panel" aria-labelledby="details-title">
        <header className="panel-heading"><Info size={20} aria-hidden="true" /><h2 id="details-title">Clinic details</h2></header>
        <ClinicDetails />
      </section>
    </aside>
    <Toaster />
  </div>;
}
