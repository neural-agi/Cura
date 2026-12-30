"use client";

import { CalendarDays, ChevronRight } from "lucide-react";
import { displayAppointmentDate } from "@/appointment-date";
import type { Availability, BookingCard, ChatMetadata } from "@/chat-types";
import { doctorFixtures } from "@/clinic";
import { ButtonCopy, DotMorph, DotMorphButton } from "./ui/animated-feedback";
import { Button } from "./ui/button";
import type { VisitDraft } from "./visit-draft";

export function AppointmentCard({ booking, manage, busy, onManage }: {
  booking: BookingCard; manage: boolean; busy: boolean; onManage: (operation: "Reschedule" | "Cancel") => void;
}) {
  const cancelled = booking.status === "cancelled";
  return <div className="appointment-card">
    <div className="appointment-caption">
      {cancelled ? <CalendarDays size={15} aria-hidden="true" /> : <DotMorph state="confirmed" />}
      {cancelled ? "Appointment cancelled" : "Appointment booked"}
    </div>
    <strong>{booking.doctor}</strong>
    <div>{displayAppointmentDate(booking.date)} at {booking.time} IST</div>
    {booking.patientName && <div className="appointment-patient">Test patient {booking.patientName}</div>}
    <div className="reference">
      <span>Confirmation reference</span>
      <div className="reference-value"><code>{booking.reference}</code><ButtonCopy value={booking.reference} /></div>
    </div>
    {manage && booking.manageable && <div className="appointment-actions">
      <Button type="button" variant="ghost" disabled={busy} onClick={() => onManage("Reschedule")}>Reschedule visit</Button>
      <Button type="button" variant="ghost" disabled={busy} onClick={() => onManage("Cancel")}>Cancel visit</Button>
    </div>}
  </div>;
}

export function ConfirmationCard({ proposal, busy, confirming, decide }: {
  proposal: NonNullable<ChatMetadata["proposal"]>; busy: boolean; confirming: boolean;
  decide: (decision: "confirm" | "dismiss") => void;
}) {
  const label = { book: "Confirm booking", reschedule: "Confirm reschedule", cancel: "Confirm cancellation" }[proposal.action];
  return <div className="appointment-card">
    <div className="appointment-caption">Pending your confirmation</div>
    <strong>{proposal.doctor}</strong>
    <div>{displayAppointmentDate(proposal.date)} at {proposal.time} IST</div>
    {proposal.patientName && <div className="appointment-patient">Test patient {proposal.patientName}</div>}
    <div className="proposal-actions">
      <DotMorphButton pending={confirming} type="button" disabled={busy} onClick={() => decide("confirm")}>{label}</DotMorphButton>
      <Button type="button" variant="ghost" disabled={busy} onClick={() => decide("dismiss")}>Discard</Button>
    </div>
  </div>;
}

export function ChatOptions({ metadata, busy, availability, schedule, send }: {
  metadata: ChatMetadata; busy: boolean;
  availability: (data: Availability, mode: VisitDraft["mode"], time: string, trigger: HTMLElement) => void;
  schedule: (trigger: HTMLElement) => void;
  send: (message: string) => void;
}) {
  const offers = metadata.alternatives ?? (metadata.availability ? [metadata.availability] : []);
  const next = metadata.scheduling?.next;
  return <>
    {next === "doctorId" && <div className="chat-doctors" aria-label="Choose a doctor">
      {doctorFixtures.map((doctor) => <Button key={doctor.id} variant="outline" type="button" disabled={busy}
        onClick={() => send("Book " + doctor.name)}>
        <span><strong>{doctor.name}</strong><small>{doctor.specialty}</small></span><ChevronRight size={16} aria-hidden="true" />
      </Button>)}
    </div>}
    {offers.map((offer) => {
      const doctor = doctorFixtures.find((item) => item.id === offer.doctorId);
      if (!doctor || offer.slots.length === 0) return null;
      return <div className="chat-offer" key={offer.doctorId + offer.date}>
        <p>{metadata.alternatives && <strong>{doctor.name} · </strong>}Choose a time <span>IST</span></p>
        <div className="slot-grid" role="group" aria-label={"Times for " + doctor.name + " on " + displayAppointmentDate(offer.date)}>
          {offer.slots.map((time) => <button type="button" className="time-slot" key={time} disabled={busy}
            onClick={(event) => availability(offer, metadata.scheduling?.mode ?? "book", time, event.currentTarget)}>{time}</button>)}
        </div>
      </div>;
    })}
    {(next === "date" || (next === "time" && offers.every((offer) => !offer.slots.length)) || metadata.availability?.slots.length === 0) &&
      <Button className="chat-option" type="button" variant="outline" disabled={busy} onClick={(event) => schedule(event.currentTarget)}>
        <CalendarDays size={16} aria-hidden="true" /> Open visit picker
      </Button>}
    {metadata.recovery && <Button className="chat-option" type="button" variant="outline" disabled={busy}
      onClick={() => send(metadata.recovery === "latest" ? "Check the latest available date" : "Speak to reception")}>
      {metadata.recovery === "latest" ? "Check latest date" : "Speak to reception"}
    </Button>}
  </>;
}
