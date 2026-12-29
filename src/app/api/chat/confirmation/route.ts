import type { NextRequest } from "next/server";
import { z } from "zod";
import { database } from "../../../../db/client";
import { decideProposal } from "../../../../server/booking";
import { patientMessages } from "../../../../server/chat";
import { json, rateLimit, readJson, requireSession, route, sameOrigin } from "../../../../server/http";

const input = z.strictObject({ id: z.uuid(), decision: z.enum(["confirm", "dismiss"]) });

export function POST(request: NextRequest) {
  return route(async () => {
    sameOrigin(request);
    const session = await requireSession(request);
    await rateLimit("confirmation:" + session.id, 15, session.id);
    const { id, decision } = await readJson(request, input);
    const result = await decideProposal(database(), session.id, id, decision);
    const messages = await patientMessages(database(), session.id);
    return json(result.ok ? { messages } : { messages, error: result.message }, result.ok ? 200 : 409);
  });
}
