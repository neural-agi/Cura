import type { NextRequest } from "next/server";
import { database } from "../../../db/client";
import { patientMessages } from "../../../server/chat";
import { json, rateLimit, route, sameOrigin } from "../../../server/http";
import { audit, createSession, findSession, sessionCookie, sessionSeconds } from "../../../server/session";

export function POST(request: NextRequest) {
  return route(async () => {
    sameOrigin(request);
    const db = database();
    const existing = await findSession(db, request.cookies.get(sessionCookie)?.value);
    if (existing) {
      await rateLimit("session:" + existing.id, 20, existing.id);
      return json({ messages: await patientMessages(db, existing.id) });
    }
    await rateLimit("bootstrap", 30);
    const { session, token } = await createSession(db);
    await audit(db, "session.created", "created", session.id);
    const response = json({ messages: [] }, 201);
    response.cookies.set(sessionCookie, token, {
      httpOnly: true, secure: process.env.APP_ORIGIN?.startsWith("https://") ?? process.env.NODE_ENV === "production",
      sameSite: "strict", path: "/", maxAge: sessionSeconds,
    });
    return response;
  });
}
