import { and, desc, eq, gt } from "drizzle-orm";
import { addDays, bookingDays, clinicDay, displayAppointmentDate, isoDay } from "../appointment-date";
import type { Availability, ChatDraft, ChatMetadata } from "../chat-types";
import { clinic, welcomeMessage } from "../clinic";
import type { Database, DatabaseExecutor, Transaction } from "../db/client";
import { doctors, messages, proposals, sessions, supportRequests } from "../db/schema";
import { availableSlots, lookupBooking, prepareBooking } from "./booking";
import { modelProvider, requestModel } from "./model";
import { deterministicAction, fieldsSchema, mentionedAppointment, prompts, requiredFields, type Fields, type Guidance, type LocalAction, type Reason, type ReceptionAction } from "./reception";
import { redact } from "./redaction";
import { audit, lockSession } from "./session";
import { dateProblem } from "./appointment-language";
import { slotStart } from "./validation";

type Reply = { body: string; metadata?: ChatMetadata };
export class ChatChanged extends Error {}

async function latestMessage(db: DatabaseExecutor, sessionId: string) {
  const [last] = await db.select({ id: messages.id }).from(messages).where(eq(messages.sessionId, sessionId)).orderBy(desc(messages.id)).limit(1);
  return last?.id ?? 0;
}

export async function patientMessages(db: Database, sessionId: string) {
  const timeline = await db.select({
    id: messages.id, role: messages.role, body: messages.body, metadata: messages.metadata, createdAt: messages.createdAt,
  }).from(messages).where(eq(messages.sessionId, sessionId)).orderBy(desc(messages.id)).limit(120);
  const [active] = await db.select({ id: proposals.id }).from(proposals).where(and(
    eq(proposals.sessionId, sessionId), eq(proposals.status, "pending"), gt(proposals.expiresAt, new Date()),
  ));
  return timeline.reverse().map((message) => {
    if (message.metadata?.proposal && message.metadata.proposal.id !== active?.id) return { ...message, metadata: null };
    return message;
  });
}

async function clinicInformation(tx: Transaction, args: Extract<ReceptionAction, { name: "clinic_information" }>["args"]): Promise<Reply> {
  const { topic, doctorId, date } = args;
  if (topic === "hours") return { body: clinic.name + " is open " + clinic.hours + ". All appointments use IST." };
  if (topic === "location") return { body: "Our fictional staging address is " + clinic.location + "." };
  const roster = await tx.select().from(doctors).orderBy(doctors.name);
  const chosen = roster.filter((doctor) => !doctorId || doctor.id === doctorId);
  if (topic === "doctors") return { body: chosen.map((doctor) => doctor.name + " · " + doctor.specialty).join("\n") || "Doctor not found." };
  if (topic === "fees") return { body: chosen.map((doctor) => doctor.name + " · ₹" + doctor.fee).join("\n") || "Doctor not found." };
  if (!doctorId || !date) return clarify(!doctorId ? "doctor" : "date_needed");
  const problem = dateProblem(date, clinicDay());
  if (problem) return clarify(problem);
  if (!chosen.length) return clarify("doctor");
  const slots = await availableSlots(tx, doctorId, date);
  const label = displayAppointmentDate(date);
  return {
    body: slots.length ? chosen[0].name + " is available on " + label + "."
      : chosen[0].name + " has no openings on " + label + ". Would you like another date or a different doctor?",
    metadata: { availability: { doctorId, date, slots } },
  };
}

const guidance: Record<Guidance, string> = {
  invalid_date: "That date doesn’t exist on the calendar. Could you check it or choose a date below?",
  ambiguous_date: "I couldn’t tell which date you meant. Write the month in full or choose a date below.",
  past_date: "That date has already passed. Would you like to choose another date?",
  booking_window: "We take bookings up to 90 days ahead. Would you like me to check the latest available date?",
  closed_day: "The clinic is closed on Sundays. I can check Monday if that works for you.",
  doctor: "Which doctor would you like to see? You can choose below or type their name.",
  ambiguous_doctor: "You mentioned more than one doctor. Which one would you like to see?",
  phone: "Please use a reserved test phone number, such as +12025550101.",
  time: "Which time works for you? Choose a half-hour time in IST, such as 09:30 or 15:00.",
  date_needed: "Which day would you like me to check? Try “tomorrow” or choose a date below.",
};

function scheduling(draft: ChatDraft, next?: keyof Fields): ChatMetadata["scheduling"] {
  if (draft.action !== "book" && draft.action !== "reschedule") return undefined;
  const { doctorId, date, time } = draft.fields;
  return { doctorId, date, time, mode: draft.action, next: next === "doctorId" || next === "date" || next === "time" ? next : undefined };
}

function clarify(issue: Guidance, draft?: ChatDraft): Reply {
  const next = issue === "doctor" || issue === "ambiguous_doctor" ? "doctorId"
    : issue === "time" ? "time" : issue === "phone" ? undefined : "date";
  const metadata: ChatMetadata = {};
  if (next) metadata.scheduling = { ...(draft ? scheduling(draft) : undefined), next };
  if (issue === "booking_window") metadata.recovery = "latest";
  return { body: guidance[issue], metadata: Object.keys(metadata).length ? metadata : undefined };
}

async function noteMisunderstanding(tx: Transaction, session: typeof sessions.$inferSelect, reply: Reply) {
  if (!session.draft) return reply;
  const attempts = (session.draft.misunderstandings ?? 0) + 1;
  await tx.update(sessions).set({ draft: { ...session.draft, misunderstandings: attempts } }).where(eq(sessions.id, session.id));
  if (attempts < 2) return reply;
  return {
    body: "I may have misunderstood. " + reply.body + " You can also ask me to connect you with reception.",
    metadata: { ...reply.metadata, recovery: "handover" as const },
  };
}

async function findSlots(tx: Transaction, session: typeof sessions.$inferSelect, query: Extract<LocalAction, { name: "find_slots" }>["args"]): Promise<Reply> {
  const today = clinicDay();
  const now = new Date();
  const horizon = addDays(today, bookingDays);
  const first = query.date ?? today;
  const limit = query.through ?? (query.date ? first : horizon);
  let roster = await tx.select().from(doctors).orderBy(doctors.name);
  if (session.draft?.action === "reschedule") {
    const verified = await lookupBooking(tx, session.id, {
      reference: session.draft.fields.reference, phone: session.draft.fields.phone,
    });
    if (!verified.ok) return { body: "Please provide the booking reference and reserved phone number first, so I can check times for your doctor." };
    roster = roster.filter((doctor) => doctor.id === verified.card.doctorId);
  } else if (query.doctorId && !query.anyDoctor) {
    roster = roster.filter((doctor) => doctor.id === query.doctorId);
  }
  for (let date = query.order === "first" ? first : limit;
    date >= first && date <= limit && date >= today && date <= horizon;
    date = addDays(date, query.order === "first" ? 1 : -1)) {
    const weekday = isoDay(date).getUTCDay();
    const matches: Availability[] = [];
    for (const doctor of roster.filter((item) => item.availability.days.includes(weekday))) {
      const slots = (await availableSlots(tx, doctor.id, date, now)).filter((slot) => {
        const period = slot < "12:00" ? "morning" : "afternoon";
        return (!query.period || query.period === period) && (!query.after || slot > query.after);
      });
      if (slots.length) matches.push({ doctorId: doctor.id, date, slots });
    }
    if (matches.length) {
      const dates = displayAppointmentDate(date);
      const times = matches.flatMap((match) => match.slots).sort();
      const highlight = query.order === "last" ? "The last opening I found is at " + times.at(-1) + " IST. "
        : "The first opening I found is at " + times[0] + " IST. ";
      return {
        body: "I found " + (query.order === "last" ? "the latest matching date" : "open appointments") + " on " + dates + ". " + highlight + "Which time works for you?",
        metadata: { alternatives: matches, scheduling: { mode: session.draft?.action === "reschedule" ? "reschedule" : "book" } },
      };
    }
  }
  return { body: "I couldn’t find an opening that matches those preferences. Try another date or a wider time range." };
}

const escalationMessages: Record<Reason, string> = {
  emergency: "If this could be a medical emergency, contact your local emergency services now. Do not wait for this staging chat. I’ve also opened a request for a test operator.",
  medical: "Please contact a qualified healthcare professional about diagnosis, treatment or medication. I’ve opened a request for a test operator for clinic-related help.",
  requested: "I’ve opened a request for a test operator. Any response will appear in this chat.",
  unsupported: "I’ve opened a request for a test operator. You can keep using this chat for scheduling and clinic information.",
};

async function handover(tx: Transaction, sessionId: string, reason: Reason): Promise<Reply> {
  await tx.insert(supportRequests).values({ sessionId, reason }).onConflictDoNothing();
  if (reason === "emergency") {
    await tx.update(supportRequests).set({ reason }).where(and(eq(supportRequests.sessionId, sessionId), eq(supportRequests.status, "open")));
  }
  return { body: escalationMessages[reason], metadata: { handover: "requested" } };
}

async function collect(tx: Transaction, session: typeof sessions.$inferSelect, args: Extract<ReceptionAction, { name: "collect_appointment_details" }>["args"]): Promise<Reply> {
  const { action } = args;
  const fields: Fields = session.draft?.action === action ? { ...session.draft.fields } : {};
  if ((args.fields.date && args.fields.date !== fields.date)
    || (args.fields.doctorId && args.fields.doctorId !== fields.doctorId)) delete fields.time;
  for (const field of requiredFields[action]) {
    const value = args.fields[field];
    if (value !== undefined) fields[field] = value;
  }
  const draft: ChatDraft = { action, fields: fields as Record<string, string> };
  if (action === "reschedule" && args.fields.doctorId) {
    const verified = await lookupBooking(tx, session.id, { reference: fields.reference, phone: fields.phone });
    if (!verified.ok || verified.card.doctorId !== args.fields.doctorId) {
      delete fields.date;
      delete fields.time;
      await tx.update(sessions).set({ draft }).where(eq(sessions.id, session.id));
      return { body: "Rescheduling keeps the original doctor. For a different doctor, cancel the earlier visit and make a separate booking." };
    }
  }
  if (fields.date && (action === "book" || action === "reschedule")) {
    const issue = dateProblem(fields.date, clinicDay()) ?? (fields.time && slotStart(fields.date, fields.time) <= new Date() ? "past_date" : undefined);
    if (issue) return noteMisunderstanding(tx, session, clarify(issue, session.draft ?? undefined));
  }
  if (action === "book" && fields.doctorId && fields.date && fields.time) {
    const slots = await availableSlots(tx, fields.doctorId, fields.date);
    if (!slots.includes(fields.time)) {
      delete fields.time;
      await tx.update(sessions).set({ draft }).where(eq(sessions.id, session.id));
      return {
        body: "That time is no longer available. Pick another time with the same doctor or choose a different date.",
        metadata: {
          scheduling: scheduling(draft, "time"),
          availability: { doctorId: fields.doctorId, date: fields.date, slots },
        },
      };
    }
  }
  const missing = requiredFields[action].find((field) => !fields[field]);
  if (missing) {
    const useful = Object.values(args.fields).some(Boolean) || session.draft?.action !== action;
    const context = scheduling(draft, missing);
    if (context && action === "reschedule" && fields.reference && fields.phone) {
      const verified = await lookupBooking(tx, session.id, { reference: fields.reference, phone: fields.phone });
      if (verified.ok) context.doctorId = verified.card.doctorId;
    }
    const reply = { body: prompts[missing], metadata: context ? { scheduling: context } : undefined };
    if (!useful) return noteMisunderstanding(tx, session, reply);
    await tx.update(sessions).set({ draft }).where(eq(sessions.id, session.id));
    await audit(tx, "conversation.draft", "collecting", session.id);
    if (action === "book" && missing === "time" && fields.doctorId && fields.date) {
      const availability = await clinicInformation(tx, { topic: "availability", doctorId: fields.doctorId, date: fields.date });
      return { body: availability.body, metadata: { ...availability.metadata, scheduling: context } };
    }
    return reply;
  }

  if (action === "lookup") {
    const result = await lookupBooking(tx, session.id, fields);
    await tx.update(sessions).set({ draft: null }).where(eq(sessions.id, session.id));
    return result.ok ? { body: "Here is the verified appointment.", metadata: { booking: result.card } } : { body: result.message };
  }
  const result = await prepareBooking(tx, session.id, { action, ...fields });
  if (!result.ok) {
    if (result.code === "unavailable") delete fields.time;
    const retry = result.code === "unavailable" ? draft : null;
    await tx.update(sessions).set({ draft: retry }).where(eq(sessions.id, session.id));
    return { body: result.message + (retry ? " Send a different date or time to continue." : ""), metadata: retry ? { scheduling: scheduling(retry, "time") } : undefined };
  }
  await tx.update(sessions).set({ draft: null }).where(eq(sessions.id, session.id));
  const actionLabel = { book: "booking", cancel: "cancellation", reschedule: "reschedule" }[result.proposal.action];
  const context = scheduling(draft);
  if (context) context.doctorId = result.proposal.doctorId;
  return { body: "Review the " + actionLabel + " details, then confirm below.", metadata: { proposal: result.proposal, scheduling: context } };
}

async function resetBooking(tx: Transaction, sessionId: string) {
  await tx.update(proposals).set({ status: "dismissed" }).where(and(eq(proposals.sessionId, sessionId), eq(proposals.status, "pending")));
  await tx.update(sessions).set({ draft: null }).where(eq(sessions.id, sessionId));
  return { body: "The current request is cleared. You can start a new booking or manage an existing appointment.", metadata: { scheduling: { reset: true as const } } };
}

async function changeDoctor(tx: Transaction, session: typeof sessions.$inferSelect): Promise<Reply> {
  const [pending] = await tx.select().from(proposals).where(and(eq(proposals.sessionId, session.id), eq(proposals.status, "pending")));
  if (session.draft?.action === "reschedule" || pending?.action === "reschedule") {
    return { body: "Rescheduling keeps the same doctor. To see a different doctor, you can cancel the original appointment and make a separate booking." };
  }
  const fields = session.draft?.action === "book" ? { ...session.draft.fields }
    : pending?.action === "book" ? (fieldsSchema.safeParse(pending.payload).data ?? {}) : undefined;
  if (!fields) {
    return { body: "For a new visit, choose another doctor below. Changing the doctor on a confirmed visit needs a separate cancellation and booking.", metadata: { scheduling: { next: "doctorId" } } };
  }
  delete fields.doctorId;
  delete fields.time;
  await resetBooking(tx, session.id);
  const draft: ChatDraft = { action: "book", fields };
  await tx.update(sessions).set({ draft }).where(eq(sessions.id, session.id));
  return { body: "You can choose a different doctor. I’ll check times with the doctor you pick.", metadata: { scheduling: scheduling(draft, "doctorId") } };
}

export async function handleChat(db: Database, session: typeof sessions.$inferSelect, text: string) {
  const version = await latestMessage(db, session.id);
  const [snapshot] = await db.select().from(sessions).where(eq(sessions.id, session.id));
  if (!snapshot || snapshot.expiresAt <= new Date()) throw new ChatChanged();
  const draft: ChatDraft | undefined = snapshot.draft ?? undefined;
  const local = deterministicAction(text, draft);
  let action: LocalAction = local;
  let source = "local";
  // Explicit safety routes and fully recognized requests take priority over model output.
  const useModel = local.name === "request_operator" && local.args.reason === "unsupported"
    || local.name === "collect_appointment_details" && draft?.action === local.args.action && !Object.values(local.args.fields).some(Boolean);
  if (useModel) {
    try {
      const provider = modelProvider();
      if (provider) {
        action = await requestModel(provider, redact(text), draft && {
          action: draft.action, missing: requiredFields[draft.action].filter((field) => !draft.fields[field]),
        });
        if (action.name === "collect_appointment_details") {
          const supplied = mentionedAppointment(text);
          action.args.fields = { ...supplied, time: supplied.time ?? action.args.fields.time };
        }
        if (action.name === "clinic_information") {
          const supplied = mentionedAppointment(text);
          action.args.doctorId = supplied.doctorId ?? draft?.fields.doctorId;
          action.args.date = supplied.date ?? draft?.fields.date;
        }
        source = "model";
      }
    } catch {
      source = "model_fallback";
    }
  }
  await db.transaction(async (tx) => {
    const current = await lockSession(tx, session.id);
    if (await latestMessage(tx, session.id) !== version) throw new ChatChanged();
    if (action.name === "collect_appointment_details") {
      await tx.update(proposals).set({ status: "dismissed" }).where(and(eq(proposals.sessionId, session.id), eq(proposals.status, "pending")));
    }

    let reply: Reply;
    switch (action.name) {
      case "collect_appointment_details": reply = await collect(tx, current, action.args); break;
      case "clinic_information": reply = await clinicInformation(tx, action.args); break;
      case "request_operator": {
        if (current.draft && action.args.reason === "unsupported") {
          const missing = requiredFields[current.draft.action].find((field) => !current.draft?.fields[field]);
          reply = await noteMisunderstanding(tx, current, {
            body: missing ? prompts[missing] : "Which appointment detail would you like to change?",
            metadata: { scheduling: scheduling(current.draft, missing) },
          });
        } else {
          reply = await handover(tx, session.id, action.args.reason);
        }
        break;
      }
      case "find_slots": reply = await findSlots(tx, current, action.args); break;
      case "clarify": reply = await noteMisunderstanding(tx, current, clarify(action.issue, current.draft ?? undefined)); break;
      case "start_over": reply = await resetBooking(tx, session.id); break;
      case "change_doctor": reply = await changeDoctor(tx, current); break;
      case "clinic_overview": reply = { body: clinic.name + " is open " + clinic.hours + ". Our fictional address is " + clinic.location + ". Ask about doctors, fees or available times." }; break;
      case "welcome": reply = { body: welcomeMessage }; break;
      case "review": {
        const [previous] = await tx.select({ metadata: messages.metadata }).from(messages)
          .where(and(eq(messages.sessionId, session.id), eq(messages.role, "assistant"))).orderBy(desc(messages.id)).limit(1);
        reply = previous?.metadata?.recovery === "latest"
          ? await findSlots(tx, current, { order: "last", anyDoctor: !current.draft?.fields.doctorId, doctorId: current.draft?.fields.doctorId })
          : { body: "Use the confirmation button on the appointment card. If you don't see a card, start a booking, reschedule or cancellation request." };
        break;
      }
    }
    const patientName = (action.name === "collect_appointment_details" ? action.args.fields.patientName : undefined)
      ?? current.draft?.fields.patientName;
    await tx.insert(messages).values([
      { sessionId: session.id, role: "patient", body: redact(text, patientName) },
      { sessionId: session.id, role: "assistant", ...reply },
    ]);
    await audit(tx, "agent." + action.name, source, session.id);
  });
}
