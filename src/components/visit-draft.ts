"use client";

import { useReducer } from "react";
import type { Availability, ChatMetadata } from "@/chat-types";
import { doctorFixtures } from "@/clinic";

type Selection = { doctorId: string; date: string; time: string };
export type Period = "morning" | "afternoon";
type Stage = "idle" | "checking" | "sending" | "error" | "send-error";
type Draft = Selection & {
  mode: "book" | "reschedule";
  period: Period;
  slots: string[] | null;
  checkedAt: number;
  revision: number;
  stage: Stage;
};
type Change =
  | { type: "doctor" | "date" | "time"; value: string }
  | { type: "period"; value: Period }
  | { type: "reset" }
  | { type: "check" | "send" | "sent" | "send-error"; revision: number }
  | { type: "slots"; revision: number; availability?: Availability; now: number }
  | { type: "context"; revision: number; metadata: ChatMetadata; now: number }
  | { type: "use-slots"; availability: Availability; mode: Draft["mode"]; now: number; time?: string };

const initial: Draft = {
  doctorId: "", date: "", time: "", mode: "book", period: "morning",
  slots: null, checkedAt: 0, revision: 0, stage: "idle",
};
const doctorIds = new Set<string>(doctorFixtures.map((doctor) => doctor.id));
const dayFormat = /^\d{4}-\d{2}-\d{2}$/;
const slotFormat = /^(?:[01]\d|2[0-3]):(?:00|30)$/;
export const availabilityLifetime = 120_000;

export function periodOf(slot: string): Period {
  return slot < "12:00" ? "morning" : "afternoon";
}

function slotsFor(result: Availability | undefined, selection: Selection) {
  if (result?.doctorId !== selection.doctorId || result.date !== selection.date || !Array.isArray(result.slots)) return null;
  return Array.from(new Set(result.slots.filter((slot) => typeof slot === "string" && slotFormat.test(slot)))).sort();
}

function newSelection(draft: Draft, selection: Selection, mode = draft.mode): Draft {
  const sameDay = mode === draft.mode && selection.doctorId === draft.doctorId && selection.date === draft.date;
  return {
    ...draft, ...selection, mode, slots: sameDay ? draft.slots : null, checkedAt: sameDay ? draft.checkedAt : 0,
    stage: "idle", revision: draft.revision + 1,
  };
}

function receiveSlots(draft: Draft, availability: Availability | undefined, now: number): Draft {
  const slots = slotsFor(availability, draft);
  const time = slots?.includes(draft.time) ? draft.time : "";
  return {
    ...draft, time, slots, checkedAt: slots ? now : 0,
    period: time ? periodOf(time) : slots?.length ? periodOf(slots[0]) : "morning",
    stage: slots === null ? "error" : "idle",
  };
}

function reducer(draft: Draft, change: Change): Draft {
  if ("revision" in change && change.revision !== draft.revision) return draft;
  switch (change.type) {
    case "doctor":
      return change.value === draft.doctorId ? draft : newSelection(draft, { doctorId: change.value, date: draft.date, time: "" });
    case "date":
      return change.value === draft.date ? draft : newSelection(draft, { ...draft, date: change.value, time: "" });
    case "time":
      return draft.slots?.includes(change.value) ? { ...draft, time: change.value } : draft;
    case "period":
      return { ...draft, period: change.value };
    case "reset":
      return { ...initial, revision: draft.revision + 1 };
    case "check":
      return { ...draft, stage: "checking" };
    case "send":
      return { ...draft, stage: "sending" };
    case "sent":
      return { ...draft, stage: "idle" };
    case "send-error":
      return { ...draft, stage: "send-error" };
    case "slots":
      return receiveSlots(draft, change.availability, change.now);
    case "use-slots": {
      const { doctorId, date } = change.availability;
      if (!doctorIds.has(doctorId) || !dayFormat.test(date)) return draft;
      const selection = { doctorId, date, time: change.time ?? "" };
      return receiveSlots(newSelection(draft, selection, change.mode), change.availability, change.now);
    }
    case "context": {
      const { availability, scheduling, proposal } = change.metadata;
      if (scheduling?.reset) return { ...initial, revision: draft.revision + 1 };
      const context = { ...scheduling, ...(proposal?.action === "book" ? proposal : undefined) };
      const doctor = context?.doctorId ?? availability?.doctorId;
      const date = context?.date ?? availability?.date;
      if (!doctor && !date && !context.mode && context.next !== "doctorId") return draft;
      const mode = scheduling?.mode ?? "book";
      const doctorId = doctor && doctorIds.has(doctor) ? doctor
        : context.next === "doctorId" || mode !== draft.mode ? "" : draft.doctorId;
      const iso = date && dayFormat.test(date) ? date : mode === draft.mode ? draft.date : "";
      const time = context?.time && slotFormat.test(context.time) ? context.time
        : doctorId === draft.doctorId && iso === draft.date && context?.next !== "time" ? draft.time : "";
      const next = newSelection(draft, { doctorId, date: iso, time }, mode);
      return availability ? receiveSlots(next, availability, change.now) : next;
    }
  }
}

export function useVisitDraft() {
  return useReducer(reducer, initial);
}

export type VisitDraft = Draft;
export type VisitChange = Change;
