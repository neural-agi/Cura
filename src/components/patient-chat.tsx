"use client";

import { CalendarCheck, CalendarDays, ClipboardList, Headset, Info } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { displayAppointmentDate } from "@/appointment-date";
import type { Availability, ChatMetadata } from "@/chat-types";
import { clinic, doctorFixtures, welcomeMessage } from "@/clinic";
import { AppointmentCard, ChatOptions, ConfirmationCard } from "./chat-appointment";
import { ClinicDetails } from "./clinic-details";
import { PromptInput, type PromptInputHandle } from "./prompt-input";
import { ScheduleVisit } from "./schedule-visit";
import { HandoverBadge } from "./ui/animated-feedback";
import { Button } from "./ui/button";
import { Bubble, BubbleContent, Message, MessageContent } from "./ui/message";
import {
  MessageScroller, MessageScrollerButton, MessageScrollerContent, MessageScrollerItem,
  MessageScrollerProvider, MessageScrollerViewport,
} from "./ui/message-scroller";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "./ui/sheet";
import { Toaster } from "./ui/sonner";
import { availabilityLifetime, useVisitDraft, type VisitDraft } from "./visit-draft";

type ChatMessage = {
  id: number; role: "assistant" | "patient" | "operator"; body: string;
  metadata: ChatMetadata | null; createdAt: string;
};
type ChatResponse = { messages?: ChatMessage[]; error?: string; sessionExpired?: boolean };
type RequestKind = "message" | "availability" | "confirm" | "dismiss";
type ActiveRequest = { kind: RequestKind; proposalId?: string };
const starters = [
  { text: "Book an appointment", icon: CalendarDays },
  { text: "Manage a booking", icon: ClipboardList },
  { text: "Clinic information", icon: Info },
  { text: "Speak to reception", icon: Headset },
];
const clock = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: clinic.timezone });
const statusLabels: Record<RequestKind, string> = {
  message: "Reception is responding…", availability: "Checking clinic availability…",
  confirm: "Saving your appointment update…", dismiss: "Discarding the proposal…",
};
const compactQuery = "(max-width: 820px), (max-height: 520px) and (max-width: 1000px)";
const subscribeCompact = (notify: () => void) => {
  const query = window.matchMedia(compactQuery);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

async function chatRequest(url: string, body?: object, signal?: AbortSignal): Promise<ChatResponse> {
  const response = await fetch(url, {
    ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
    signal, cache: "no-store",
  });
  const data: ChatResponse = await response.json();
  if (response.status === 401) return { sessionExpired: true, error: data.error };
  if (!response.ok && !data.error) throw new Error("Reception is temporarily unavailable.");
  return data;
}

function ChatBubble({ role, body, createdAt, grouped, continues, children }: Pick<ChatMessage, "role" | "body"> & {
  createdAt?: string; grouped?: boolean; continues?: boolean; children?: ReactNode;
}) {
  const name = role === "patient" ? "You" : role === "operator" ? "Test operator" : "Reception";
  return <Message align={role === "patient" ? "end" : "start"} data-role={role} data-grouped={grouped}>
    <MessageContent>
      <span className={grouped ? "sr-only" : "sender"}>{name}</span>
      <Bubble><BubbleContent>{body}</BubbleContent>{children}</Bubble>
      {createdAt && !continues && <time className="message-time" dateTime={createdAt}>{clock.format(new Date(createdAt))}</time>}
    </MessageContent>
  </Message>;
}

function sameTurn(a: ChatMessage | undefined, b: ChatMessage | undefined) {
  return Boolean(a && b && a.role === b.role && Math.abs(Date.parse(a.createdAt) - Date.parse(b.createdAt)) < 90_000);
}

export function ClinicMark() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M5 19c2.6-4.9 6.4-9 13.5-13M8.5 16C4 14 5 8.5 8 5.5c.8 3 2.2 5 3.2 6.6m.9.4c2.3.4 5.8-.1 7.4-3.9m-9.3 6.5c2.9 1.2 5.7.8 7.6-.4" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

export function PatientChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState<ActiveRequest>();
  const [error, setError] = useState("");
  const [retryText, setRetryText] = useState("");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [visit, changeVisit] = useVisitDraft();
  const compact = useSyncExternalStore(subscribeCompact, () => matchMedia(compactQuery).matches, () => false);
  const submitting = useRef(false);
  const composer = useRef<PromptInputHandle>(null);
  const rail = useRef<HTMLElement>(null);
  const modalOrigin = useRef<HTMLElement | null>(null);
  const initial = useRef<Promise<ChatResponse> | null>(null);
  const [initialMessageId, setInitialMessageId] = useState(0);
  const busy = Boolean(active);
  const recovery = [...messages].reverse().find((message) => message.role === "operator" || message.metadata?.handover === "requested");
  const receptionStatus = recovery?.role === "operator" ? "Staff reply received"
    : recovery ? "Test staff requested" : "Automated reception";
  const latest = messages.at(-1)?.id;
  const currentBookings = new Map(messages.flatMap((message) => message.metadata?.booking ? [[message.metadata.booking.reference, message.id] as const] : []));

  useEffect(() => {
    let mounted = true;
    initial.current ??= chatRequest("/api/session", {});
    void initial.current.then((data) => {
      if (!mounted) return;
      if (data.error) setError(data.error);
      if (data.messages) {
        setInitialMessageId(data.messages.at(-1)?.id ?? 0);
        setMessages(data.messages);
        const context = [...data.messages].reverse().find((message) => message.metadata?.scheduling || message.metadata?.proposal)?.metadata;
        if (context) changeVisit({ type: "context", revision: 0, metadata: { scheduling: context.scheduling, proposal: context.proposal }, now: Date.now() });
        setReady(true);
      }
    }).catch(() => { if (mounted) setError("Reception is unavailable. Reload this page to reconnect."); });
    return () => { mounted = false; };
  }, [changeVisit]);

  useEffect(() => {
    const query = window.matchMedia(compactQuery);
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (!event.matches) setScheduleOpen(false);
    };
    query.addEventListener("change", closeOnDesktop);
    return () => query.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => {
    if (!compact || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const home = document.getElementById("main-content");
    if (!home) return;
    let frame = 0;
    const resize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (viewport.scale !== 1 || document.activeElement?.id !== "message") {
          home.style.removeProperty("--reception-viewport");
          return;
        }
        home.style.setProperty("--reception-viewport", viewport.height + "px");
        const composer = document.querySelector(".prompt-form");
        if (composer && composer.getBoundingClientRect().bottom > viewport.height + viewport.offsetTop) {
          composer.scrollIntoView({ block: "end" });
        }
      });
    };
    viewport.addEventListener("resize", resize);
    home.addEventListener("focusin", resize);
    home.addEventListener("focusout", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      home.removeEventListener("focusin", resize);
      home.removeEventListener("focusout", resize);
      cancelAnimationFrame(frame);
      home.style.removeProperty("--reception-viewport");
    };
  }, [compact]);

  useEffect(() => {
    if (!ready || busy) return;
    const controller = new AbortController();
    let polling = false;
    const interval = setInterval(() => {
      if (polling || submitting.current || document.visibilityState !== "visible") return;
      polling = true;
      void chatRequest("/api/chat", undefined, controller.signal).then((data) => {
        if (controller.signal.aborted || submitting.current) return;
        if (data.messages) setMessages(data.messages);
        if (data.sessionExpired) {
          changeVisit({ type: "reset" });
          setReady(false);
          setError("This chat expired. Reload to start a new chat.");
        }
      }).catch(() => { /* Interactive requests show connection failures. */ }).finally(() => { polling = false; });
    }, 8_000);
    return () => { clearInterval(interval); controller.abort(); };
  }, [ready, busy, changeVisit]);

  function openSchedule(origin: HTMLElement) {
    if (!compact) {
      const target = rail.current?.querySelector<HTMLElement>(".schedule-panel");
      target?.focus();
      return;
    }
    modalOrigin.current = origin;
    setScheduleOpen(true);
  }

  async function send(url: string, payload: object, request: ActiveRequest): Promise<ChatResponse | undefined> {
    if (!ready || submitting.current) return;
    submitting.current = true;
    setActive(request);
    setError("");
    setRetryText("");
    try {
      const data = await chatRequest(url, payload);
      if (data.sessionExpired) {
        setReady(false);
        changeVisit({ type: "reset" });
        setError("This chat expired. Reload to start a new chat.");
        return;
      }
      if (data.messages) setMessages(data.messages);
      if (data.error) {
        setError(data.error);
        return;
      }
      if (!data.messages) throw new Error("Missing conversation");
      return data;
    } catch {
      setError("Reception is unavailable. Check your connection and try again.");
    } finally {
      submitting.current = false;
      setActive(undefined);
    }
  }

  async function sendText(message: string, fromComposer = false) {
    if (!message.trim() || !ready || submitting.current) return;
    const result = await send("/api/chat", { message }, { kind: "message" });
    const response = result?.messages?.at(-1);
    if (response?.metadata) changeVisit({ type: "context", revision: visit.revision, metadata: response.metadata, now: Date.parse(response.createdAt) });
    if (fromComposer) {
      if (result) setText((current) => current === message ? "" : current);
      else setRetryText(message);
      composer.current?.focus();
    }
    return result;
  }

  async function decide(id: string, decision: "confirm" | "dismiss") {
    const result = await send("/api/chat/confirmation", { id, decision }, { kind: decision, proposalId: id });
    if (!result) return;
    changeVisit({ type: "reset" });
    const booking = result.messages?.at(-1)?.metadata?.booking;
    if (booking) toast.success(booking.status === "cancelled" ? "Cancellation saved" : "Appointment saved");
    if (decision === "dismiss") toast.success("Request discarded");
    composer.current?.focus();
  }

  async function check() {
    const doctor = doctorFixtures.find((item) => item.id === visit.doctorId);
    if (!doctor || !visit.date || !ready || submitting.current) return;
    const revision = visit.revision;
    changeVisit({ type: "check", revision });
    const message = "Show me " + doctor.name + "’s available times for " + displayAppointmentDate(visit.date) + ".";
    const result = await send("/api/chat", { message }, { kind: "availability" });
    const response = result?.messages?.at(-1);
    changeVisit({ type: "slots", revision, now: response ? Date.parse(response.createdAt) : 0, availability: response?.metadata?.availability });
  }

  async function start(now: number) {
    if (!ready || submitting.current || !visit.slots?.includes(visit.time)) return;
    if (!Number.isFinite(visit.checkedAt) || now - visit.checkedAt >= availabilityLifetime) {
      await check();
      return;
    }
    const doctor = doctorFixtures.find((item) => item.id === visit.doctorId);
    if (!doctor || !visit.date) return;
    const revision = visit.revision;
    changeVisit({ type: "send", revision });
    const label = visit.mode === "reschedule" ? "Reschedule my appointment" : "Book " + doctor.name;
    const result = await sendText(label + " on " + displayAppointmentDate(visit.date) + " at " + visit.time + " IST.");
    changeVisit({ type: result ? "sent" : "send-error", revision });
    if (result) setScheduleOpen(false);
  }

  function chooseSlot(availability: Availability, mode: VisitDraft["mode"], time: string, trigger: HTMLElement, checkedAt: number) {
    changeVisit({ type: "use-slots", availability, now: checkedAt, mode, time });
    openSchedule(trigger);
  }

  const schedule = <ScheduleVisit ready={ready} busy={busy} draft={visit} change={changeVisit} check={() => void check()} start={(now) => void start(now)} />;

  return <div className="reception-grid">
    <div className="mobile-tools">
      <Sheet open={scheduleOpen && compact} onOpenChange={setScheduleOpen}>
        <SheetTrigger asChild><Button variant="outline" onClick={(event) => { modalOrigin.current = event.currentTarget; }}>
          <CalendarDays size={16} aria-hidden="true" /> Find a visit
        </Button></SheetTrigger>
        <SheetContent onCloseAutoFocus={(event) => {
          if (modalOrigin.current && compact) {
            event.preventDefault();
            modalOrigin.current.focus();
          }
          modalOrigin.current = null;
        }}>
          <SheetTitle>Find a visit</SheetTitle>
          <SheetDescription>Appointment times are in IST.</SheetDescription>
          {compact && schedule}
        </SheetContent>
      </Sheet>
      <Sheet>
        <SheetTrigger asChild><Button variant="outline"><Info size={16} aria-hidden="true" /> Clinic details</Button></SheetTrigger>
        <SheetContent>
          <SheetTitle>Clinic details</SheetTitle>
          <SheetDescription className="sr-only">Fictional Paperfern Clinic information</SheetDescription>
          <ClinicDetails />
        </SheetContent>
      </Sheet>
    </div>

    <section className="chat" aria-labelledby="chat-title">
      <header className="chat-header">
        <span className="reception-mark"><ClinicMark /></span>
        <div><h2 id="chat-title">Reception</h2><p>Appointments and clinic enquiries</p></div>
        <p className="reception-status"><Headset size={14} aria-hidden="true" />{receptionStatus}</p>
      </header>
      <MessageScrollerProvider autoScroll defaultScrollPosition="end" scrollEdgeThreshold={24}>
        <MessageScroller className="chat-scroller">
          <MessageScrollerViewport className="chat-viewport" aria-label="Reception transcript">
            <MessageScrollerContent className="chat-messages" aria-label="Conversation">
              <MessageScrollerItem messageId="welcome">
                <ChatBubble role="assistant" body={welcomeMessage} />
                {messages.length === 0 && <div className="quick-actions" aria-label="Suggested messages">
                  {starters.map(({ text: label, icon: Icon }) => <Button key={label} type="button" variant="outline" disabled={!ready || busy}
                    onClick={() => void sendText(label)}><Icon size={15} aria-hidden="true" />{label}</Button>)}
                </div>}
              </MessageScrollerItem>
              {messages.map(({ id, role, body, metadata, createdAt }, index) => {
                const grouped = sameTurn(messages[index - 1], messages[index]);
                const continues = sameTurn(messages[index], messages[index + 1]);
                const booking = metadata?.booking;
                const proposal = metadata?.proposal;
                return <MessageScrollerItem key={id} messageId={String(id)} data-grouped={grouped} data-arrival={id > initialMessageId}>
                  <ChatBubble role={role} body={body} createdAt={createdAt} grouped={grouped} continues={continues}>
                    {booking && <AppointmentCard booking={booking} busy={busy} manage={currentBookings.get(booking.reference) === id}
                      onManage={(operation) => void sendText(operation + " " + booking.reference)} />}
                    {proposal && <ConfirmationCard proposal={proposal} busy={busy}
                      confirming={active?.kind === "confirm" && active.proposalId === proposal.id}
                      decide={(decision) => void decide(proposal.id, decision)} />}
                    {metadata && (id === latest || metadata.availability || metadata.alternatives) &&
                      <ChatOptions metadata={metadata} busy={busy}
                        availability={(data, mode, time, trigger) => chooseSlot(data, mode, time, trigger, Date.parse(createdAt))}
                        schedule={openSchedule} send={(value) => void sendText(value)} />}
                    {(role === "operator" || metadata?.handover === "requested") &&
                      <HandoverBadge replied={role === "operator"} />}
                  </ChatBubble>
                </MessageScrollerItem>;
              })}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>

      <div className="chat-controls">
        {error && <div className="chat-error-row">
          <p className="chat-error" role="alert">{error}</p>
          {!ready ? <button type="button" onClick={() => window.location.reload()}>Reload chat</button>
            : retryText && text === retryText ? <button type="button" disabled={busy} onClick={() => void sendText(retryText, true)}>Try again</button> : null}
        </div>}
        {active && <p className="chat-status" role="status"><span className="status-dot" aria-hidden="true" />{statusLabels[active.kind]}</p>}
        {!ready && !error && <p className="chat-status" role="status">Connecting to reception…</p>}
        <PromptInput text={text} setText={setText} ready={ready} busy={busy} input={composer} submit={() => void sendText(text, true)} />
      </div>
    </section>

    <aside className="right-rail" ref={rail} aria-label="Appointments and clinic details">
      <section className="schedule-panel" tabIndex={-1} aria-labelledby="schedule-title">
        <header className="panel-heading"><CalendarCheck size={20} aria-hidden="true" />
          <div><h2 id="schedule-title">Find a visit</h2><p>Appointment times in IST</p></div>
        </header>
        {!compact && schedule}
      </section>
      <section className="clinic-panel" aria-labelledby="details-title">
        <header className="panel-heading"><Info size={18} aria-hidden="true" /><h2 id="details-title">Clinic details</h2></header>
        <ClinicDetails />
      </section>
    </aside>
    <Toaster />
  </div>;
}
