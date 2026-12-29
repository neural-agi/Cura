import { z } from "zod";

export const dateInput = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((date) => {
  const parsed = new Date(date + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
});
export const timeInput = z.string().regex(/^(?:[01]\d|2[0-3]):(?:00|30)$/);
export const doctorInput = z.string().regex(/^[a-z]+(?:-[a-z]+)*$/).max(48);
export const phoneInput = z.string().regex(/^\+1[2-9]\d{2}55501\d{2}$/);
export const nameInput = z.string().trim().min(2).max(60).regex(/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u);
export const referenceInput = z.string().trim().toUpperCase().regex(/^CURA-[0-9A-F]{24}$/);
export const slotInput = z.strictObject({ doctorId: doctorInput, date: dateInput, time: timeInput });
const ownership = { reference: referenceInput, phone: phoneInput };
export const lookupInput = z.strictObject(ownership);
export const mutationInput = z.discriminatedUnion("action", [
  slotInput.extend({ action: z.literal("book"), patientName: nameInput, phone: phoneInput }),
  z.strictObject({ ...ownership, action: z.literal("cancel") }),
  z.strictObject({ ...ownership, action: z.literal("reschedule"), date: dateInput, time: timeInput }),
]);

export function slotStart(date: string, time: string): Date {
  return new Date(date + "T" + time + ":00+05:30");
}

export function clinicDateTime(value: Date) {
  const indiaTime = new Date(value.getTime() + 330 * 60_000).toISOString();
  return { date: indiaTime.slice(0, 10), time: indiaTime.slice(11, 16) };
}
