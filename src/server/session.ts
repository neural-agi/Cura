import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { Database, Transaction } from "../db/client";
import { auditEvents, sessions } from "../db/schema";

export const sessionCookie = "cura_session";
export const sessionSeconds = 7 * 24 * 60 * 60;

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(db: Database) {
  const token = randomBytes(32).toString("base64url");
  const [session] = await db.insert(sessions).values({
    tokenHash: digest(token),
    expiresAt: new Date(Date.now() + sessionSeconds * 1000),
  }).returning();
  return { session, token };
}

export async function findSession(db: Database, token: string | undefined) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return undefined;
  const [session] = await db.select().from(sessions).where(and(eq(sessions.tokenHash, digest(token)), gt(sessions.expiresAt, new Date())));
  return session;
}

export async function lockSession(tx: Transaction, sessionId: string) {
  const [session] = await tx.select().from(sessions).where(eq(sessions.id, sessionId)).for("update");
  if (!session || session.expiresAt <= new Date()) throw new SessionExpired();
  return session;
}

export class SessionExpired extends Error {}

type AuditExecutor = Pick<Database, "insert">;
export async function audit(db: AuditExecutor, event: string, outcome: string, sessionId?: string) {
  await db.insert(auditEvents).values({ event, outcome, sessionId });
}
