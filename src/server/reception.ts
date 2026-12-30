import { clinicDay } from "../appointment-date";
import { readAppointmentDate, readAppointmentTime, type DateProblem } from "./appointment-language";
import { z } from "zod";
import { doctorFixtures } from "../clinic";
import { dateInput, doctorInput, nameInput, phoneInput, referenceInput, timeInput } from "./validation";

export const operation = z.enum(["book", "cancel", "reschedule", "lookup"]);
export const topic = z.enum(["hours", "fees", "doctors", "location", "availability"]);
export const supportReason = z.enum(["unsupported", "medical", "emergency", "requested"]);
export const fieldsSchema = z.strictObject({
  doctorId: doctorInput.optional(), date: dateInput.optional(), time: timeInput.optional(),
  patientName: nameInput.optional(), phone: phoneInput.optional(), reference: referenceInput.optional(),
});
export type Fields = z.infer<typeof fieldsSchema>;
export type Field = keyof Fields;
export type Reason = z.infer<typeof supportReason>;

export const tools = {
  collect_appointment_details: z.strictObject({ action: operation, fields: fieldsSchema }),
  clinic_information: z.strictObject({ topic, doctorId: doctorInput.optional(), date: dateInput.optional() }),
  request_operator: z.strictObject({ reason: supportReason }),
};
export type ReceptionAction =
  | { name: "collect_appointment_details"; args: z.infer<typeof tools.collect_appointment_details> }
  | { name: "clinic_information"; args: z.infer<typeof tools.clinic_information> }
  | { name: "request_operator"; args: z.infer<typeof tools.request_operator> }
  | { name: "welcome" | "review" };

export const requiredFields: Record<z.infer<typeof operation>, Field[]> = {
  book: ["doctorId", "date", "time", "patientName", "phone"],
  cancel: ["reference", "phone"],
  reschedule: ["reference", "phone", "date", "time"],
  lookup: ["reference", "phone"],
};
export const prompts: Record<Field, string> = {
  doctorId: "Which doctor would you like? Dr. Amara Vale, Dr. Niko Sen, or Dr. Leena Moss?",
  date: "What date works for you? Use YYYY-MM-DD, within the next 90 days.",
  time: "What time works for you? Use a half-hour time in IST, such as 09:00 or 14:30.",
  patientName: "What synthetic patient name should I use? You can enter Avery Demo.",
  phone: "What reserved test phone number should I use? For example, +12025550101.",
  reference: "What is the CURA confirmation reference from your appointment card?",
};


type SearchSlots = {
  doctorId?: string;
  date?: string;
  through?: string;
  period?: "morning" | "afternoon";
  after?: string;
  order: "first" | "last";
  anyDoctor: boolean;
};

export type Guidance = DateProblem | "doctor" | "ambiguous_doctor" | "phone" | "time" | "date_needed";

function matchingDoctors(text: string) {
  const normalized = text.toLowerCase();
  return doctorFixtures.filter((doctor) => normalized.includes(doctor.name.toLowerCase())
    || normalized.includes(doctor.id) || normalized.includes(doctor.specialty.toLowerCase())
    || doctor.id.split("-").some((name) => new RegExp("\\b" + name + "\\b", "i").test(text)));
}

export function mentionedAppointment(text: string) {
  const doctors = matchingDoctors(text);
  const date = readAppointmentDate(text, clinicDay());
  return {
    doctorId: doctors.length === 1 ? doctors[0].id : undefined,
    date: date.problem || date.through ? undefined : date.date,
    time: readAppointmentTime(text).time,
  };
}

function safety(text: string): Reason | undefined {
  if (/\b(emergency|heart attack|stroke|suicid\w*|overdos\w*|unconscious|choking|severe bleeding|chest pain|can't breathe|cannot breathe|difficulty breathing)\b/i.test(text)) return "emergency";
  if (/\b(diagnos\w*|prescri\w*|symptom\w*|dosage|medicine should|what should i take|medical advice|fever|rash|painful|headache|vomit\w*|medication|treatment|treat my|i (?:have|feel) (?:a |an )?(?:pain|sick|dizzy))\b/i.test(text)) return "medical";
  if (/\b((?:talk|speak) (?:to|with) (?:(?:a |an )(?:human|operator|person)|someone|reception)|human (?:support|help)|(?:test )?operator|handover)\b/i.test(text)) return "requested";
}

function bookingIntent(text: string) {
  if (/\b(reschedule|move my|change my appointment)\b/i.test(text)) return "reschedule";
  if (/\b(?:cancel|cancellation|call off\b[^.!?\n]*\b(?:appointment|visit)|(?:appointment|visit) off the calendar)\b/i.test(text)) return "cancel";
  if (/\b(look up|find my appointment|appointment status|manage a booking)\b/i.test(text)) return "lookup";
  if (/\b(book|schedule|make an appointment)\b/i.test(text)) return "book";
}

export type LocalAction = ReceptionAction
  | { name: "start_over" | "change_doctor" | "clinic_overview" }
  | { name: "clarify"; issue: Guidance; date?: string }
  | { name: "find_slots"; args: SearchSlots };

export function deterministicAction(text: string, draft?: { action: z.infer<typeof operation>; fields: Fields }, today = clinicDay()): LocalAction {
  const risk = safety(text);
  if (risk) return { name: "request_operator", args: { reason: risk } };
  if (/^(?:please )?(?:start over|(?:i )?changed my mind|never mind|reset (?:my |the )?booking)[.!\s]*$/i.test(text)) return { name: "start_over" };
  if (/\b(?:change|switch) (?:to )?(?:my |the |a different )?doctor\b/i.test(text)) return { name: "change_doctor" };
  if (/^(?:yes|confirm|confirm it|looks good|go ahead)[.!\s]*$/i.test(text)) return { name: "review" };
  if (/^clinic information[.!\s]*$/i.test(text)) return { name: "clinic_overview" };

  const explicit = bookingIntent(text);
  const action = explicit ?? draft?.action;
  const doctors = matchingDoctors(text);
  const doctorId = doctors.length === 1 ? doctors[0].id : undefined;
  const availability = /\b(availability|available|open slots|free slots|openings)\b/i.test(text);
  if (!explicit && !availability) {
    const faq = /\b(fees?|cost|consultation charge|price)\b/i.test(text) ? "fees"
      : /\b(location|address|where (?:are|is))\b/i.test(text) ? "location"
      : /\b(hours|timings|when (?:are|is).*open)\b/i.test(text) ? "hours"
      : /\b(doctors|specialists|specialties|clinic information)\b/i.test(text) ? "doctors" : undefined;
    if (faq) return { name: "clinic_information", args: { topic: faq, doctorId } };
  }

  const dates = readAppointmentDate(text, today);
  const times = readAppointmentTime(text);
  const nextField = draft && requiredFields[draft.action].find((field) => !draft.fields[field]);
  const earliest = /\b(earliest|soonest|first available)\b/i.test(text);
  const latest = /\b(latest|last available)\b/i.test(text);
  const anyDoctor = /\b(?:any|whichever) (?:available )?(?:doctor|clinician)\b/i.test(text);
  const period = !times.time && !times.after && !/\b(?:past|quarter|half|\d)\b/i.test(text)
    ? /\bmorning\b/i.test(text) ? "morning" : /\bafternoon\b/i.test(text) ? "afternoon" : undefined
    : undefined;
  const scheduling = availability || !action || action === "book" || action === "reschedule";
  if (scheduling && (availability || action || dates.problem === "booking_window" || dates.date || earliest || latest)) {
    if (/\b(?:not|except|anything but)\s+(?:today|tomorrow|next|this|the day after|\d)/i.test(text)) {
      return { name: "clarify", issue: "ambiguous_date" };
    }
    if (doctorId && /\b(?:not|except|anyone but)\s+(?:dr\.?|doctor)\s/i.test(text)) {
      return { name: "clarify", issue: "ambiguous_doctor" };
    }
    if (dates.problem) return { name: "clarify", issue: dates.problem, date: dates.date };
    if (times.invalid) return { name: "clarify", issue: "time" };
    if (doctors.length > 1 && !anyDoctor) return { name: "clarify", issue: "ambiguous_doctor" };
    if ((earliest && latest) || (/\bmorning\b/i.test(text) && /\bafternoon\b/i.test(text))) {
      return { name: "clarify", issue: "time" };
    }
    const search = earliest || latest || anyDoctor || dates.through || period || times.after;
    if (search && (availability || action === "book" || action === "reschedule" || (!action && (earliest || latest || anyDoctor || dates.through)))) {
      return { name: "find_slots", args: {
        doctorId: anyDoctor ? undefined : doctorId ?? draft?.fields.doctorId,
        date: dates.date ?? ((!earliest && !latest) ? draft?.fields.date : undefined),
        through: dates.through, period, after: times.after, anyDoctor, order: latest ? "last" : "first",
      } };
    }
    if (availability && !explicit) return { name: "clinic_information", args: { topic: "availability", doctorId: doctorId ?? draft?.fields.doctorId, date: dates.date ?? draft?.fields.date } };
    if (!action && dates.date && !doctorId && text.length < 35) return { name: "clarify", issue: "doctor" };
  }

  const phone = phoneInput.safeParse(text.match(/\+1[2-9]\d{2}55501\d{2}(?!\d)/)?.[0]).data;
  if (!phone && action && (nextField === "phone" || /\b(?:phone|mobile|number)\b/i.test(text)) && /\+?\d[\d()\s-]{6,}\d/.test(text)) {
    return { name: "clarify", issue: "phone" };
  }
  if (nextField === "doctorId" && !doctorId && /\b(?:dr\.?|doctor)\s+\S+/i.test(text) && !explicit) {
    return { name: "clarify", issue: "doctor" };
  }
  const reference = referenceInput.safeParse(text.match(/\bCURA-[0-9a-f]{24}\b/i)?.[0]).data;
  const named = text.match(/\b(?:my name is|patient name is|name:)\s+([\p{L}\p{M} .'-]+?)(?=\s+(?:phone|with|for|on|at)\b|[,;\n]|$)/iu)?.[1];
  const patientName = nameInput.safeParse(named ?? (nextField === "patientName" && !doctorId && !explicit && !dates.date && !times.time ? text : undefined)).data;
  if (action) return { name: "collect_appointment_details", args: {
    action, fields: { doctorId, date: dates.date, time: times.time, phone, reference, patientName },
  } };
  if (/^(?:hi|hello|hey|help|menu|start)[.!\s]*$/i.test(text)) return { name: "welcome" };
  return { name: "request_operator", args: { reason: "unsupported" } };
}
