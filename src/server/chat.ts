import { and, desc, eq, gt } from "drizzle-orm";
import type { ChatDraft, ChatMetadata } from "../chat-types";
import { clinic, welcomeMessage } from "../clinic";
import type { Database, DatabaseExecutor, Transaction } from "../db/client";
import { doctors, messages, proposals, sessions, supportRequests } from "../db/schema";
import { availableSlots, lookupBooking, prepareBooking } from "./booking";
import { modelProvider, requestModel } from "./model";
import { deterministicAction, prompts, requiredFields, type Fields, type Reason, type ReceptionAction } from "./reception";
import { redact } from "./redaction";
import { audit, lockSession } from "./session";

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
  if (!doctorId || !date) return { body: "Ask for availability with a doctor and a date, such as “Availability for Dr. Amara Vale on YYYY-MM-DD”." };
  const slots = await availableSlots(tx, doctorId, date);
  return {
    body: slots.length ? "Available on " + date + " (IST)\n" + slots.join(" · ") : "There are no available slots for that doctor and date.",
    metadata: { availability: { doctorId, date, slots } },
  };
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
  for (const field of requiredFields[action]) {
    const value = args.fields[field];
    if (value !== undefined) fields[field] = value;
  }
  const missing = requiredFields[action].find((field) => !fields[field]);
  if (missing) {
    await tx.update(sessions).set({ draft: { action, fields: fields as Record<string, string> } }).where(eq(sessions.id, session.id));
    await audit(tx, "conversation.draft", "collecting", session.id);
    return { body: prompts[missing] };
  }

  if (action === "lookup") {
    const result = await lookupBooking(tx, session.id, fields);
    await tx.update(sessions).set({ draft: null }).where(eq(sessions.id, session.id));
    return result.ok ? { body: "Here is the verified appointment.", metadata: { booking: result.card } } : { body: result.message };
  }
  const result = await prepareBooking(tx, session.id, { action, ...fields });
  if (!result.ok) {
    if (result.code === "unavailable") delete fields.time;
    const retry = result.code === "unavailable" ? { action, fields: fields as Record<string, string> } : null;
    await tx.update(sessions).set({ draft: retry }).where(eq(sessions.id, session.id));
    return { body: result.message + (retry ? " Send a different date or time to continue." : "") };
  }
  await tx.update(sessions).set({ draft: null }).where(eq(sessions.id, session.id));
  const actionLabel = { book: "booking", cancel: "cancellation", reschedule: "reschedule" }[result.proposal.action];
  return { body: "Review the " + actionLabel + " details, then confirm below.", metadata: { proposal: result.proposal } };
}

export async function handleChat(db: Database, session: typeof sessions.$inferSelect, text: string) {
  const version = await latestMessage(db, session.id);
  const [snapshot] = await db.select().from(sessions).where(eq(sessions.id, session.id));
  if (!snapshot || snapshot.expiresAt <= new Date()) throw new ChatChanged();
  const draft: ChatDraft | undefined = snapshot.draft ?? undefined;
  const local = deterministicAction(text, draft);
  let action = local;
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
          const { doctorId, date, time } = action.args.fields;
          action.args.fields = { doctorId, date, time };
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
      case "request_operator": reply = await handover(tx, session.id, action.args.reason); break;
      case "welcome": reply = { body: welcomeMessage }; break;
      case "review": reply = { body: "Use the confirmation button on the appointment card. If you don't see a card, start a booking, reschedule or cancellation request." }; break;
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
