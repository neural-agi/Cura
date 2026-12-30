"use client";

import { CalendarDays, ChevronDown } from "lucide-react";
import { LayoutGroup } from "motion/react";
import { useId, useState, type Dispatch } from "react";
import { TZDate } from "react-day-picker";
import { bookingDays, clinicDay, displayAppointmentDate } from "@/appointment-date";
import { clinic, doctorFixtures } from "@/clinic";
import { AnimatedBackground } from "./ui/animated-feedback";
import { Button } from "./ui/button";
import { Calendar } from "./ui/calendar";
import { Choicebox, ChoiceboxItem } from "./ui/choicebox";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { periodOf, type VisitChange, type VisitDraft } from "./visit-draft";

const periods = [{ id: "morning", label: "Morning" }, { id: "afternoon", label: "Afternoon" }] as const;

export function ScheduleVisit({ ready, busy, draft, change, check, start }: {
  ready: boolean; busy: boolean; draft: VisitDraft; change: Dispatch<VisitChange>;
  check: () => void; start: (now: number) => void;
}) {
  const id = useId();
  const { doctorId, date, slots, period, time, stage } = draft;
  const [dateOpen, setDateOpen] = useState(false);
  const lockedDoctor = draft.mode === "reschedule";
  const today = TZDate.tz(clinic.timezone);
  today.setHours(0, 0, 0, 0);
  const lastDay = new TZDate(today.getTime(), clinic.timezone);
  lastDay.setDate(lastDay.getDate() + bookingDays);
  const selectedDate = date ? new TZDate(new Date(date + "T00:00:00+05:30").getTime(), clinic.timezone) : undefined;
  const dateLabel = date ? displayAppointmentDate(date) : "";
  const listed = slots?.filter((slot) => periodOf(slot) === period) ?? [];
  const hasChoice = Boolean(doctorId || date);
  const sending = stage === "sending";
  const checking = stage === "checking";
  const canContinue = slots?.includes(time) && periodOf(time) === period;

  return <div className="schedule-body">
    <div className="schedule-step">
      <h3 id={id + "-doctor"}>Doctor</h3>
      {lockedDoctor && !doctorId && <p className="schedule-note">Verify the appointment in chat to check times with your doctor.</p>}
      <Choicebox value={doctorId} disabled={sending || lockedDoctor} aria-labelledby={id + "-doctor"}
        onValueChange={(value) => change({ type: "doctor", value })}>
        {doctorFixtures.map((item) => <ChoiceboxItem key={item.id} value={item.id} title={item.name} description={item.specialty}>
          <span className="doctor-fee">₹{item.fee}</span>
        </ChoiceboxItem>)}
      </Choicebox>
    </div>
    <div className="schedule-step schedule-date-step">
      <h3>Date</h3>
      <Popover open={dateOpen} onOpenChange={setDateOpen} modal>
        <PopoverTrigger asChild>
          <button type="button" className="date-trigger" disabled={sending} aria-label={date ? "Change date, " + dateLabel : "Choose a date"}>
            <CalendarDays size={17} aria-hidden="true" />
            <span>{dateLabel || "Choose a date"}</span>
            <ChevronDown size={15} aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent aria-label="Appointment date" onOpenAutoFocus={(event) => event.preventDefault()}>
          <Calendar mode="single" timeZone={clinic.timezone} autoFocus selected={selectedDate} defaultMonth={selectedDate ?? today}
            disabled={[{ before: today }, { after: lastDay }, { dayOfWeek: [0] }]} startMonth={today} endMonth={lastDay}
            onSelect={(day) => {
              if (!day) return;
              change({ type: "date", value: clinicDay(day) });
              setDateOpen(false);
            }} />
        </PopoverContent>
      </Popover>
    </div>

    {slots && <div className="schedule-step time-step">
      <h3>Available times <span>IST</span></h3>
      {slots.length > 0 && <LayoutGroup id={id}>
        <div className="segments" role="group" aria-label="Time period">
          {periods.map(({ id: option, label }) => <button key={option} type="button" disabled={sending}
            aria-pressed={option === period} onClick={() => change({ type: "period", value: option })}>
            <AnimatedBackground active={option === period} /><span className="segment-label">{label}</span>
          </button>)}
        </div>
        {listed.length ? <div className="slot-grid">
          {listed.map((slot) => <button key={slot} className="time-slot" type="button" disabled={sending}
            aria-pressed={slot === time} onClick={() => change({ type: "time", value: slot })}>{slot}</button>)}
        </div> : <p className="schedule-note" role="status">No slots in this time period.</p>}
      </LayoutGroup>}
      {!slots.length && <p className="schedule-note" role="status">No slots on this date. Try another day or doctor.</p>}
    </div>}

    <footer className="schedule-footer">
      {stage === "error" && <p className="chat-error" role="alert">Availability couldn’t be loaded. Try again.</p>}
      {stage === "send-error" && <p className="chat-error" role="alert">The request couldn’t be sent. Try again.</p>}
      {slots?.length
        ? <Button type="button" disabled={busy || !canContinue} onClick={() => start(Date.now())}>
          {sending ? "Sending…" : checking ? "Checking…" : "Continue in chat"}
        </Button>
        : <Button type="button" disabled={!ready || busy || !doctorId || !date} onClick={check}>
          {checking ? "Checking…" : "Check availability"}
        </Button>}
      {hasChoice && <div className="schedule-secondary">
        {slots?.length ? <Button type="button" variant="ghost" disabled={busy} onClick={check}>Refresh times</Button> : null}
        <Button type="button" variant="ghost" disabled={sending || lockedDoctor} onClick={() => change({ type: "reset" })}>Reset selections</Button>
      </div>}
    </footer>
  </div>;
}
