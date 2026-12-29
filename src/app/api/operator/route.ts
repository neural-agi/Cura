import type { NextRequest } from "next/server";
import { z } from "zod";
import { HttpError, json, readJson, route, sameOrigin } from "../../../server/http";
import { operatorConversation, operatorOverview, requireOperator, respondToRequest } from "../../../server/operator";

const replyInput = z.strictObject({ requestId: z.uuid(), text: z.string().trim().min(1).max(500) });

export function GET(request: NextRequest) {
  return route(async () => {
    await requireOperator(request);
    const id = request.nextUrl.searchParams.get("session");
    if (!id) return json(await operatorOverview());
    if (!z.uuid().safeParse(id).success) throw new HttpError(400, "Conversation ID was invalid.");
    return json(await operatorConversation(id));
  });
}

export function POST(request: NextRequest) {
  return route(async () => {
    sameOrigin(request);
    await requireOperator(request);
    const { requestId, text } = await readJson(request, replyInput);
    await respondToRequest(requestId, text);
    return json({ saved: true });
  });
}
