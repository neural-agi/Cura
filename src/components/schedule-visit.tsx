"use client";

import { CalendarDays, ChevronDown, Clock3 } from "lucide-react";
import { LayoutGroup } from "motion/react";
import { useId, useState } from "react";
import { TZDate } from "react-day-picker";
import type { ChatMetadata } from "@/chat-types";
import { clinic, doctorFixtures } from "@/clinic";
import { AnimatedBackground, AnimatedGroup } from "./ui/animated-feedback";
import { Button } from "./ui/button";
import { Calendar } from "./ui/calendar";
import { Choicebox, ChoiceboxItem } from "./ui/choicebox";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

type Availability = NonNullable<ChatMetadata["availability"]>;
type Period = "morning" | "afternoon";
const periodOptions = [{ id: "morning", label: "Morning" }, { id: "afternoon", label: "Afternoon" }] as const;
const calendarDate = new Intl.DateTimeFormat("en-CA", { timeZone: clinic.timezone, year: "numeric", month: "2-digit", day: "2-digit" });
const displayDate = new Intl.DateTimeFormat("en-IN", { timeZone: clinic.timezone, weekday: "short", day: "numeric", month: "short", year: "numeric" });

function periodOf(slot: string): Period {
  return Number(slot.slice(0, 2)) < 12 ? "morning" : "afternoon";
}

function validatedSlots(result: Availability | undefined, doctorId: string, date: string) {
  if (result?.doctorId !== doctorId || result.date !== date || !Array.isArray(result.slots)) return null;
  return Array.from(new Set(result.slots.filter((slot) => typeof slot === "string" && /^(?:[01]\d|2[0-3]):(?:00|30)$/.test(slot))));
}

// Watermelon Schedule Date's framed picker and action footer, for one clinic date.
export function ScheduleVisit({ ready, busy, checkAvailability, startBooking }: {
  ready: boolean; busy: boolean;
  checkAvailability: (message: string) => Promise<Availability | undefined>;
  startBooking: (message: string) => Promise<boolean>;
}) {
  const id = useId();
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState<Date>();
  const [dateOpen, setDateOpen] = useState(false);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [period, setPeriod] = useState<Period>("morning");
  const [time, setTime] = useState("");
  const [state, setState] = useState<"checking" | "booking" | "error" | "booking-error" | "idle">("idle");
  const doctor = doctorFixtures.find((item) => item.id === doctorId);
  const iso = date ? calendarDate.format(date) : "";
  const today = TZDate.tz(clinic.timezone);
  today.setHours(0, 0, 0, 0);
  const lastDay = new TZDate(today.getTime(), clinic.timezone);
  lastDay.setDate(lastDay.getDate() + 90);
  const listed = slots?.filter((slot) => periodOf(slot) === period) ?? [];

  function resetResult() {
    setSlots(null);
    setTime("");
    setState("idle");
  }

  async function check() {
    if (!ready || busy || !doctor || !iso) return;
    setState("checking");
    setSlots(null);
    setTime("");
    const data = await checkAvailability("Availability for " + doctor.name + " on " + iso);
    const result = validatedSlots(data, doctor.id, iso);
    setSlots(result);
    setPeriod(result?.length ? periodOf(result[0]) : "morning");
    setState(result === null ? "error" : "idle");
  }

  async function request() {
    if (!ready || busy || !doctor || !iso || !slots?.includes(time)) return;
    setState("booking");
    const sent = await startBooking("Book " + doctor.name + " on " + iso + " at " + time);
    if (sent) resetResult();
    else setState("booking-error");
  }

  return <div className="schedule-body">
    <div className="schedule-step">
      <h3 id={id + "-doctor"}>1. Choose a doctor</h3>
      <Choicebox value={doctorId} disabled={busy} aria-labelledby={id + "-doctor"}
        onValueChange={(value) => { setDoctorId(value); resetResult(); }}>
        {doctorFixtures.map((item) => <ChoiceboxItem key={item.id} value={item.id} title={item.name} description={item.specialty}>
          <span className="doctor-fee">₹{item.fee}</span>
        </ChoiceboxItem>)}
      </Choicebox>
    </div>
    <div className="schedule-step schedule-date-step">
      <h3 id={id + "-date"}>2. Select a date</h3>
      <Popover open={dateOpen} onOpenChange={setDateOpen} modal>
        <PopoverTrigger asChild>
          <button type="button" className="date-trigger" disabled={busy} aria-label={date ? "Change date, " + displayDate.format(date) : "Choose a date"}>
            <CalendarDays size={17} aria-hidden="true" />
            <span>{date ? displayDate.format(date) : "Choose a date"}</span>
            <ChevronDown size={15} aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent aria-label="Appointment date" onOpenAutoFocus={(event) => event.preventDefault()}>
          <Calendar mode="single" timeZone={clinic.timezone} autoFocus selected={date} defaultMonth={date ?? today}
            disabled={[{ before: today }, { after: lastDay }]} startMonth={today} endMonth={lastDay}
            onSelect={(day) => {
              if (!day) return;
              setDate(day);
              setDateOpen(false);
              resetResult();
            }} />
        </PopoverContent>
      </Popover>
    </div>

    {slots !== null && <div className="schedule-step time-step">
      <h3>3. Select an available time <span>IST</span></h3>
      {slots.length > 0 && <LayoutGroup id={id}>
        <div className="segments" role="group" aria-label="Time period">
          {periodOptions.map(({ id: option, label }) => <button key={option} type="button" disabled={busy}
            aria-pressed={option === period} onClick={() => { setPeriod(option); setTime(""); }}>
            <AnimatedBackground active={option === period} /><span className="segment-label">{label}</span>
          </button>)}
        </div>
        {listed.length ? <AnimatedGroup key={period}>
          {listed.map((slot) => <button key={slot} className="time-slot" type="button" disabled={busy}
            aria-pressed={slot === time} onClick={() => setTime(slot)}>{slot}</button>)}
        </AnimatedGroup> : <p className="schedule-note" role="status">No slots in this time period.</p>}
      </LayoutGroup>}
      {!slots.length && <p className="schedule-note" role="status">No slots on this date. Try another day or doctor.</p>}
    </div>}

    <footer className="schedule-footer">
      {state === "error" && <p className="chat-error" role="alert">Availability couldn’t be loaded. Try again.</p>}
      {state === "booking-error" && <p className="chat-error" role="alert">The request couldn’t be sent. Try again.</p>}
      {slots?.length
        ? <Button type="button" disabled={busy || !time} onClick={() => void request()}>
          {state === "booking" ? "Sending…" : "Continue in chat"}
        </Button>
        : <Button type="button" disabled={!ready || busy || !doctor || !date} onClick={() => void check()}>
          <Clock3 size={16} aria-hidden="true" /> {state === "checking" ? "Checking…" : "Check availability"}
        </Button>}
    </footer>
  </div>;
}
