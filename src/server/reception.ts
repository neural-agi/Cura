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

function relatedDoctor(text: string) {
  return doctorFixtures.find((doctor) => {
    const parts = doctor.id.split("-");
    return text.toLowerCase().includes(doctor.name.toLowerCase()) || text.toLowerCase().includes(doctor.id)
      || parts.some((part) => new RegExp("\\b" + part + "\\b", "i").test(text));
  })?.id;
}

function safety(text: string): Reason | undefined {
  if (/\b(emergency|heart attack|stroke|suicid\w*|overdos\w*|unconscious|choking|severe bleeding|chest pain|can't breathe|cannot breathe|difficulty breathing)\b/i.test(text)) return "emergency";
  if (/\b(diagnos\w*|prescri\w*|symptom\w*|dosage|medicine should|what should i take|medical advice|fever|rash|painful|headache|vomit\w*|medication|treatment|treat my|i (?:have|feel) (?:a |an )?(?:pain|sick|dizzy))\b/i.test(text)) return "medical";
  if (/\b(talk to (?:a |an )?(?:human|operator|person)|human (?:support|help)|(?:test )?operator|handover)\b/i.test(text)) return "requested";
}

export function deterministicAction(text: string, draft?: { action: z.infer<typeof operation>; fields: Fields }): ReceptionAction {
  const risk = safety(text);
  if (risk) return { name: "request_operator", args: { reason: risk } };
  if (!draft && /^(?:yes|confirm|confirm it|looks good)[.!\s]*$/i.test(text)) return { name: "review" };

  const doctorId = relatedDoctor(text);
  const date = dateInput.safeParse(text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]).data;
  const timeText = text.match(/\b(\d{1,2}):([0-5]\d)(?:\s*(am|pm))?\b/i);
  const hour = timeText && (timeText[3] ? Number(timeText[1]) % 12 + (timeText[3].toLowerCase() === "pm" ? 12 : 0) : Number(timeText[1]));
  const time = timeInput.safeParse(timeText && String(hour).padStart(2, "0") + ":" + timeText[2]).data;
  const phone = phoneInput.safeParse(text.match(/\+1[2-9]\d{2}55501\d{2}(?!\d)/)?.[0]).data;
  const reference = referenceInput.safeParse(text.match(/\bCURA-[0-9a-f]{24}\b/i)?.[0]).data;

  const nextField = draft && requiredFields[draft.action].find((field) => !draft.fields[field]);
  const named = text.match(/\b(?:my name is|patient name is|name:)\s+([\p{L}\p{M} .'-]+?)(?=\s+(?:phone|with|for|on|at)\b|[,;\n]|$)/iu)?.[1];
  const patientName = nameInput.safeParse(named ?? (nextField === "patientName" && !doctorId ? text : undefined)).data;
  const explicit = /\b(reschedule|move my|change my appointment)\b/i.test(text) ? "reschedule"
    : /\b(?:cancel|cancellation|call off\b[^.!?\n]*\b(?:appointment|visit)|(?:appointment|visit) off the calendar)\b/i.test(text) ? "cancel"
    : /\b(look up|find my appointment|appointment status)\b/i.test(text) ? "lookup"
    : /\b(book|schedule|make an appointment)\b/i.test(text) ? "book" : undefined;

  if (!explicit) {
    const request = /\b(availability|available|open slots|free slots)\b/i.test(text) ? "availability"
      : /\b(fees?|cost|consultation charge|price)\b/i.test(text) ? "fees"
      : /\b(location|address|where (?:are|is))\b/i.test(text) ? "location"
      : /\b(hours|timings|when (?:are|is).*open)\b/i.test(text) ? "hours"
      : /\b(doctors|specialists|specialties)\b/i.test(text) ? "doctors" : undefined;
    if (request) return { name: "clinic_information", args: { topic: request, doctorId, date } };
  }

  const action = explicit ?? draft?.action;
  if (action) return { name: "collect_appointment_details", args: { action, fields: { doctorId, date, time, phone, reference, patientName } } };
  if (/^(?:hi|hello|hey|help|menu|start)[.!\s]*$/i.test(text)) return { name: "welcome" };
  return { name: "request_operator", args: { reason: "unsupported" } };
}
