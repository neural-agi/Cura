import { randomBytes } from "node:crypto";
import { and, eq, gte, lt } from "drizzle-orm";
import { z } from "zod";
import { bookingDays, calendarDay } from "../appointment-date";
import { syntheticPatients } from "../clinic";
import type { BookingCard, ChatMetadata } from "../chat-types";
import type { Database, DatabaseExecutor, Transaction } from "../db/client";
import { appointments, doctors, messages, proposals, sessions } from "../db/schema";
import { audit, lockSession } from "./session";
import { clinicDateTime, dateInput, doctorInput, lookupInput, mutationInput, phoneInput, nameInput, slotStart } from "./validation";

type Appointment = typeof appointments.$inferSelect;
type Doctor = typeof doctors.$inferSelect;
type Mutation = z.infer<typeof mutationInput>;
const createPayload = z.strictObject({
  doctorId: doctorInput, date: dateInput, time: z.string().regex(/^(?:[01]\d|2[0-3]):(?:00|30)$/),
  patientName: nameInput, phone: phoneInput,
});
const existingPayload = createPayload.omit({ patientName: true, phone: true }).extend({
  appointmentId: z.uuid(), version: z.number().int().positive(),
});

const proposalLifetime = 10 * 60_000;
const defaultErrors = {
  invalid: "Those details were invalid. Check the doctor, date, time and synthetic details.",
  unavailable: "That time is no longer available. I can check other times with the same doctor.",
  unverified: "I couldn’t verify that appointment for this chat. Check the reference and synthetic phone you used to book.",
  expired: "This confirmation has expired or was replaced. Start the request again.",
  stale: "The appointment changed. Please start the request again.",
};
type Failure = keyof typeof defaultErrors;
function failure(code: Failure) {
  return { ok: false as const, code, message: defaultErrors[code] };
}

function card(booking: Appointment, doctor: Doctor): BookingCard {
  const patientName = syntheticPatients.find((patient) => patient.name === booking.patientName)?.name;
  return {
    doctor: doctor.name, doctorId: doctor.id, reference: booking.reference, status: booking.status, ...clinicDateTime(booking.startsAt),
    patientName, manageable: booking.status === "booked" && booking.startsAt > new Date(),
  };
}

async function getDoctor(db: DatabaseExecutor, id: string) {
  const [doctor] = await db.select().from(doctors).where(eq(doctors.id, id));
  return doctor;
}

function inSchedule(doctor: Doctor, date: string, time: string, now: Date) {
  const start = slotStart(date, time);
  const day = new Date(date + "T00:00:00Z").getUTCDay();
  const [hours, minutes] = time.split(":").map(Number);
  const minute = hours * 60 + minutes;
  const { days, start: opens, end: closes } = doctor.availability;
  return start > now && start.getTime() < now.getTime() + bookingDays * calendarDay
    && days.includes(day) && minute >= opens && minute + 30 <= closes && minute % 30 === 0;
}

export async function availableSlots(db: DatabaseExecutor, doctorId: string, date: string, now = new Date()) {
  if (!doctorInput.safeParse(doctorId).success || !dateInput.safeParse(date).success) return [];
  const doctor = await getDoctor(db, doctorId);
  if (!doctor) return [];
  const start = slotStart(date, "00:00");
  const finish = new Date(start.getTime() + 86_400_000);
  const booked = await db.select({ startsAt: appointments.startsAt }).from(appointments).where(and(
    eq(appointments.doctorId, doctorId), eq(appointments.status, "booked"),
    gte(appointments.startsAt, start), lt(appointments.startsAt, finish),
  ));
  const occupied = new Set(booked.map(({ startsAt }) => clinicDateTime(startsAt).time));
  const slots: string[] = [];
  for (let minute = doctor.availability.start; minute < doctor.availability.end; minute += 30) {
    const time = [Math.floor(minute / 60), minute % 60].map((value) => String(value).padStart(2, "0")).join(":");
    if (inSchedule(doctor, date, time, now) && !occupied.has(time)) slots.push(time);
  }
  return slots;
}

async function verifiedAppointment(tx: Transaction, sessionId: string, input: z.infer<typeof lookupInput>) {
  const [appointment] = await tx.select().from(appointments).where(and(
    eq(appointments.sessionId, sessionId), eq(appointments.reference, input.reference), eq(appointments.phone, input.phone),
  ));
  if (!appointment) return undefined;
  const doctor = await getDoctor(tx, appointment.doctorId);
  return doctor ? { appointment, doctor } : undefined;
}

export async function lookupBooking(tx: Transaction, sessionId: string, data: unknown) {
  await lockSession(tx, sessionId);
  const input = lookupInput.safeParse(data);
  if (!input.success) {
    await audit(tx, "appointment.lookup", "invalid", sessionId);
    return failure("invalid");
  }
  const verified = await verifiedAppointment(tx, sessionId, input.data);
  await audit(tx, "appointment.lookup", verified ? "verified" : "denied", sessionId);
  return verified ? { ok: true as const, card: card(verified.appointment, verified.doctor) } : failure("unverified");
}

async function detailsForProposal(tx: Transaction, sessionId: string, input: Mutation) {
  if (input.action === "book") {
    const doctor = await getDoctor(tx, input.doctorId);
    if (!doctor || !(await availableSlots(tx, input.doctorId, input.date)).includes(input.time)) return failure("unavailable");
    const { doctorId, date, time, phone, patientName } = input;
    return { ok: true as const, doctor, payload: { doctorId, date, time, phone, patientName } };
  }

  const verified = await verifiedAppointment(tx, sessionId, input);
  if (!verified || verified.appointment.status !== "booked" || verified.appointment.startsAt <= new Date()) return failure("unverified");
  const { appointment, doctor } = verified;
  const requested = input.action === "cancel" ? clinicDateTime(appointment.startsAt) : { date: input.date, time: input.time };
  if (input.action === "reschedule" && !(await availableSlots(tx, doctor.id, requested.date)).includes(requested.time)) {
    return failure("unavailable");
  }
  return { ok: true as const, doctor, payload: { doctorId: doctor.id, appointmentId: appointment.id, version: appointment.version, ...requested } };
}

export async function prepareBooking(tx: Transaction, sessionId: string, data: unknown) {
  await lockSession(tx, sessionId);
  const input = mutationInput.safeParse(data);
  if (!input.success) {
    await audit(tx, "appointment.prepare", "invalid", sessionId);
    return failure("invalid");
  }
  const details = await detailsForProposal(tx, sessionId, input.data);
  if (!details.ok) {
    await audit(tx, "appointment.prepare", details.code, sessionId);
    return details;
  }
  await tx.update(proposals).set({ status: "dismissed" }).where(and(eq(proposals.sessionId, sessionId), eq(proposals.status, "pending")));
  const [proposal] = await tx.insert(proposals).values({
    sessionId, action: input.data.action, payload: details.payload, expiresAt: new Date(Date.now() + proposalLifetime),
  }).returning();
  await audit(tx, "appointment.prepare", input.data.action, sessionId);
  const patientName = "patientName" in input.data ? input.data.patientName : undefined;
  return {
    ok: true as const,
    proposal: {
      id: proposal.id, action: proposal.action, doctor: details.doctor.name, doctorId: details.doctor.id,
      date: details.payload.date, time: details.payload.time,
      patientName: syntheticPatients.find((patient) => patient.name === patientName)?.name,
    },
  };
}

function pgConstraint(error: unknown): string | undefined {
  if (typeof error !== "object" || !error) return undefined;
  if ("code" in error && error.code === "23505" && "constraint_name" in error && typeof error.constraint_name === "string") return error.constraint_name;
  return "cause" in error ? pgConstraint(error.cause) : undefined;
}

async function applyProposal(tx: Transaction, proposal: typeof proposals.$inferSelect) {
  const payload = proposal.action === "book" ? createPayload.safeParse(proposal.payload) : existingPayload.safeParse(proposal.payload);
  if (!payload.success) return failure("invalid");
  const details = payload.data;
  const doctor = await getDoctor(tx, details.doctorId);
  if (!doctor) return failure("unavailable");
  if (proposal.action !== "cancel" && !inSchedule(doctor, details.date, details.time, new Date())) return failure("unavailable");
  const startsAt = slotStart(details.date, details.time);

  try {
    return await tx.transaction(async (savepoint) => {
      if ("patientName" in details) {
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const reference = "CURA-" + randomBytes(12).toString("hex").toUpperCase();
          const [booking] = await savepoint.insert(appointments).values({
            sessionId: proposal.sessionId, doctorId: doctor.id, reference, startsAt,
            patientName: details.patientName, phone: details.phone,
          }).onConflictDoNothing({ target: appointments.reference }).returning();
          if (booking) return { ok: true as const, card: card(booking, doctor) };
        }
        throw new Error("Could not allocate an appointment reference");
      }

      const [booking] = await savepoint.update(appointments).set({
        ...(proposal.action === "cancel" ? { status: "cancelled" as const } : { startsAt }),
        version: details.version + 1,
        updatedAt: new Date(),
      }).where(and(
        eq(appointments.id, details.appointmentId), eq(appointments.sessionId, proposal.sessionId),
        eq(appointments.doctorId, doctor.id), eq(appointments.version, details.version),
        eq(appointments.status, "booked"), gte(appointments.startsAt, new Date()),
      )).returning();
      return booking ? { ok: true as const, card: card(booking, doctor) } : failure("stale");
    });
  } catch (error) {
    if (pgConstraint(error) === "appointments_active_slot") return failure("unavailable");
    throw error;
  }
}

export async function decideProposal(db: Database, sessionId: string, proposalId: string, decision: "confirm" | "dismiss") {
  if (!z.uuid().safeParse(proposalId).success || !["confirm", "dismiss"].includes(decision)) return failure("invalid");
  return db.transaction(async (tx) => {
    await lockSession(tx, sessionId);
    const [proposal] = await tx.select().from(proposals).where(and(eq(proposals.id, proposalId), eq(proposals.sessionId, sessionId)));
    if (decision === "confirm" && proposal?.status === "confirmed" && proposal.result) {
      return { ok: true as const, card: proposal.result };
    }
    if (!proposal || proposal.status !== "pending" || proposal.expiresAt <= new Date()) {
      if (proposal?.status === "pending") await tx.update(proposals).set({ status: "failed" }).where(eq(proposals.id, proposal.id));
      await audit(tx, "appointment.confirmation", "denied", sessionId);
      return failure("expired");
    }
    if (decision === "dismiss") {
      await tx.update(proposals).set({ status: "dismissed" }).where(eq(proposals.id, proposal.id));
      await tx.update(sessions).set({ draft: null }).where(eq(sessions.id, sessionId));
      await tx.insert(messages).values({ sessionId, role: "assistant", body: "I discarded that request." });
      await audit(tx, "appointment.confirmation", "dismissed", sessionId);
      return { ok: true as const, card: null };
    }

    const result = await applyProposal(tx, proposal);
    await tx.update(proposals).set(result.ok ? { status: "confirmed", result: result.card } : { status: "failed" }).where(eq(proposals.id, proposal.id));
    await tx.update(sessions).set({ draft: null }).where(eq(sessions.id, sessionId));
    const metadata: ChatMetadata | undefined = result.ok ? { booking: result.card, scheduling: { reset: true } } : undefined;
    const confirmedMessage = { book: "Your appointment is booked.", cancel: "Your appointment is cancelled.", reschedule: "Your appointment is rescheduled." };
    await tx.insert(messages).values({
      sessionId, role: "assistant", body: result.ok ? confirmedMessage[proposal.action] : result.message, metadata,
    });
    await audit(tx, "appointment." + proposal.action, result.ok ? "committed" : result.code, sessionId);
    return result;
  });
}
