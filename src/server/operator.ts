import { createHash, timingSafeEqual } from "node:crypto";
import { asc, desc, eq, max, sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { database } from "../db/client";
import { appointments, auditEvents, doctors, messages, sessions, supportRequests } from "../db/schema";
import { HttpError, rateLimit } from "./http";
import { redact } from "./redaction";
import { audit } from "./session";

export function operatorEnabled() {
  const length = process.env.OPERATOR_SECRET?.length ?? 0;
  return process.env.ENABLE_TEST_OPERATOR === "true" && length >= 32 && length <= 249;
}

export function matchesSecret(header: string | null, secret: string) {
  if (!header?.startsWith("Bearer ") || header.length > 256) return false;
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(header.slice(7)), hash(secret));
}

export async function requireOperator(request: NextRequest) {
  if (!operatorEnabled()) throw new HttpError(404, "Test operator access is disabled.");
  if (!matchesSecret(request.headers.get("authorization"), process.env.OPERATOR_SECRET!)) {
    await rateLimit("operator:denied", 12);
    await audit(database(), "operator.authorization", "denied");
    throw new HttpError(401, "Operator access secret is invalid.");
  }
  await rateLimit("operator:authorized", 45);
}

export async function operatorOverview() {
  const db = database();
  const [requests, bookings, auditLog, conversations] = await Promise.all([
    db.select().from(supportRequests).orderBy(asc(supportRequests.status), desc(supportRequests.createdAt)).limit(50),
    db.select({
      sessionId: appointments.sessionId, doctor: doctors.name, startsAt: appointments.startsAt,
      status: appointments.status, version: appointments.version,
      referenceSuffix: sql<string>`right(${appointments.reference}, 6)`,
    }).from(appointments).innerJoin(doctors, eq(doctors.id, appointments.doctorId))
      .orderBy(desc(appointments.updatedAt)).limit(50),
    db.select().from(auditEvents).orderBy(desc(auditEvents.id)).limit(100),
    db.select({ sessionId: messages.sessionId, lastMessage: max(messages.createdAt) })
      .from(messages).groupBy(messages.sessionId).orderBy(desc(max(messages.createdAt))).limit(50),
  ]);
  await audit(db, "operator.logs", "viewed");
  return { requests, bookings, auditLog, conversations };
}

export async function operatorConversation(sessionId: string) {
  const db = database();
  const [session] = await db.select({ id: sessions.id }).from(sessions).where(eq(sessions.id, sessionId));
  if (!session) throw new HttpError(404, "Conversation not found.");
  const timeline = await db.select({ id: messages.id, role: messages.role, body: messages.body, createdAt: messages.createdAt })
    .from(messages).where(eq(messages.sessionId, sessionId)).orderBy(desc(messages.id)).limit(120);
  await audit(db, "operator.conversation", "viewed", sessionId);
  return { messages: timeline.reverse() };
}

export async function respondToRequest(requestId: string, text: string) {
  const db = database();
  await db.transaction(async (tx) => {
    const [request] = await tx.select().from(supportRequests).where(eq(supportRequests.id, requestId)).for("update");
    if (!request) throw new HttpError(404, "Support request not found.");
    if (request.status !== "open") throw new HttpError(409, "This support request has already received a reply.");
    await tx.insert(messages).values({ sessionId: request.sessionId, role: "operator", body: redact(text) });
    await tx.update(supportRequests).set({ status: "responded", resolvedAt: new Date() }).where(eq(supportRequests.id, request.id));
    await audit(tx, "operator.support", "responded", request.sessionId);
  });
}
