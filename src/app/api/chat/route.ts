import type { NextRequest } from "next/server";
import { z } from "zod";
import { database } from "../../../db/client";
import { handleChat, patientMessages } from "../../../server/chat";
import { json, rateLimit, readJson, requireSession, route, sameOrigin, HttpError } from "../../../server/http";
import { audit } from "../../../server/session";

const input = z.strictObject({ message: z.string().trim().min(1).max(500) });

export function GET(request: NextRequest) {
  return route(async () => {
    const session = await requireSession(request);
    await rateLimit("read:" + session.id, 50, session.id);
    return json({ messages: await patientMessages(database(), session.id) });
  });
}

export function POST(request: NextRequest) {
  return route(async () => {
    sameOrigin(request);
    const session = await requireSession(request);
    await rateLimit("chat:" + session.id, 20, session.id);
    await rateLimit("chat:all", 100);
    const { message } = await readJson(request, input).catch(async (error: unknown) => {
      if (error instanceof HttpError) await audit(database(), "chat.input", "invalid", session.id);
      throw error;
    });
    await handleChat(database(), session, message);
    return json({ messages: await patientMessages(database(), session.id) });
  });
}
