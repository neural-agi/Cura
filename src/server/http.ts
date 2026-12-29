import { sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";
import { database } from "../db/client";
import { rateLimits } from "../db/schema";
import { ChatChanged } from "./chat";
import { audit, findSession, sessionCookie, SessionExpired } from "./session";

export class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store", ...(status === 429 ? { "Retry-After": "60" } : {}) } });
}

export async function route(run: () => Promise<NextResponse>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status);
    if (error instanceof ChatChanged) return json({ error: "This chat changed. Refresh and retry your message." }, 409);
    if (error instanceof SessionExpired) return json({ error: "Your test session expired. Reload to start a new chat." }, 401);
    try { await audit(database(), "http.failure", "internal"); } catch { /* Database outage. */ }
    console.error("CURA could not complete a request.");
    return json({ error: "Reception is temporarily unavailable. Please try again." }, 503);
  }
}

export function sameOrigin(request: NextRequest) {
  const expected = process.env.APP_ORIGIN ?? (process.env.NODE_ENV === "production" ? undefined : request.nextUrl.origin);
  if (!expected || request.headers.get("origin") !== expected) throw new HttpError(403, "Request origin is not allowed.");
}

export async function readJson<T>(request: NextRequest, schema: z.ZodType<T>): Promise<T> {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") throw new HttpError(415, "JSON body required.");
  if (Number(request.headers.get("content-length")) > 4096) throw new HttpError(413, "Request is too large.");
  const stream = request.body?.getReader();
  if (!stream) throw new HttpError(400, "Request body is required.");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let total = 0;
  let raw = "";
  try {
    for (;;) {
      const { value, done } = await stream.read();
      if (done) break;
      total += value.byteLength;
      if (total > 4096) {
        await stream.cancel();
        throw new HttpError(413, "Request is too large.");
      }
      raw += decoder.decode(value, { stream: true });
    }
    const parsed = schema.safeParse(JSON.parse(raw + decoder.decode()));
    if (!parsed.success) throw new HttpError(400, "Request details were invalid.");
    return parsed.data;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Request details were invalid.");
  } finally {
    stream.releaseLock();
  }
}

export async function rateLimit(key: string, max: number, sessionId?: string) {
  const db = database();
  const window = Math.floor(Date.now() / 60_000);
  const [result] = await db.insert(rateLimits).values({ key, window, hits: 1 }).onConflictDoUpdate({
    target: rateLimits.key,
    set: {
      window: sql`greatest(${rateLimits.window}, excluded."window")`,
      hits: sql`case when ${rateLimits.window} < excluded."window" then 1 else least(${rateLimits.hits} + 1, ${max + 2}) end`,
    },
  }).returning({ hits: rateLimits.hits });
  if (result.hits > max) {
    if (result.hits === max + 1) await audit(db, "http.rate_limit", "blocked", sessionId);
    throw new HttpError(429, "Too many requests. Try again in a minute.");
  }
}

export async function requireSession(request: NextRequest) {
  const session = await findSession(database(), request.cookies.get(sessionCookie)?.value);
  if (!session) throw new HttpError(401, "Your test session expired. Reload to start a new chat.");
  return session;
}
