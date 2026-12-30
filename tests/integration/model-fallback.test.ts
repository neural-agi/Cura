import { desc, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { doctorFixtures } from "../../src/clinic";
import { connect } from "../../src/db/client";
import { appointments, auditEvents, doctors, proposals } from "../../src/db/schema";
import { handleChat, patientMessages } from "../../src/server/chat";
import { prompts } from "../../src/server/reception";
import { createSession } from "../../src/server/session";

const url = process.env.TEST_DATABASE_URL;

const faults = {
  timeout: (_input: RequestInfo | URL, init?: RequestInit) => {
    const signal = init?.signal;
    if (!signal) throw new Error("The model request did not have a timeout signal");
    return new Promise<Response>((_resolve, reject) => {
      const guard = setTimeout(() => reject(new Error("The timeout signal did not fire")), 8_000);
      signal.addEventListener("abort", () => {
        clearTimeout(guard);
        reject(signal.reason);
      }, { once: true });
    });
  },
  "invalid JSON": async () => new Response("{", { headers: { "Content-Type": "application/json" } }),
  "unsupported tool": async () => Response.json({
    choices: [{ message: { tool_calls: [{ function: { name: "confirm_booking", arguments: "{}" } }] } }],
  }),
  "HTTP 429": async () => Response.json({ error: { message: "Synthetic provider limit" } }, {
    status: 429, headers: { "Retry-After": "60" },
  }),
} satisfies Record<string, typeof fetch>;

describe.skipIf(!url)("reception model failure handling (PostgreSQL)", () => {
  let connection: ReturnType<typeof connect>;

  beforeAll(async () => {
    connection = connect(url!);
    await connection.db.insert(doctors).values(doctorFixtures).onConflictDoNothing();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  afterAll(async () => { await connection?.client.end(); });

  it("keeps the doctor and date explicitly supplied when a structured tool proposes different values", async () => {
    vi.stubEnv("LLM_BASE_URL", "https://provider.example.test/v1");
    vi.stubEnv("LLM_MODEL", "synthetic-test-model");
    vi.stubEnv("LLM_API_KEY", "synthetic-test-credential");
    const responder = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      choices: [{ message: { tool_calls: [{ function: {
        name: "collect_appointment_details",
        arguments: JSON.stringify({ action: "book", fields: { doctorId: "niko-sen", date: "2028-06-15", time: "11:30" } }),
      } }] } }],
    }));
    vi.stubGlobal("fetch", responder);
    const { db } = connection;
    const { session } = await createSession(db);
    const monday = new Date();
    monday.setUTCDate(monday.getUTCDate() + (((8 - monday.getUTCDay()) % 7) || 7) + 21);
    const date = monday.toISOString().slice(0, 10);
    await handleChat(db, session, "Could I arrange a visit with Dr. Amara Vale on " + date + " at 10:30?");
    expect(responder).toHaveBeenCalledOnce();
    expect((await patientMessages(db, session.id)).at(-1)?.metadata?.scheduling).toMatchObject({ doctorId: "amara-vale", date, time: "10:30" });
    expect(await db.select().from(appointments).where(eq(appointments.sessionId, session.id))).toHaveLength(0);
  });

  it.each(Object.entries(faults))("keeps the draft usable after a provider %s", async (name, fault) => {
    vi.stubEnv("LLM_BASE_URL", "https://provider.example.test/v1");
    vi.stubEnv("LLM_MODEL", "synthetic-test-model");
    vi.stubEnv("LLM_API_KEY", "synthetic-test-credential");
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(fault);
    vi.stubGlobal("fetch", fetchMock);

    const { db } = connection;
    const { session } = await createSession(db);
    const monday = new Date();
    monday.setUTCDate(monday.getUTCDate() + ((8 - monday.getUTCDay()) % 7 || 7));
    const date = monday.toISOString().slice(0, 10);
    await handleChat(db, session, "Book Dr. Amara Vale on " + date);
    await handleChat(db, session, "My name is Morgan Test, +12025550103");
    expect(fetchMock).not.toHaveBeenCalled();

    await handleChat(db, session, "Half past eleven in the morning");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    if (name === "timeout") {
      expect(fetchMock.mock.calls[0]?.[1]?.signal?.reason).toMatchObject({ name: "TimeoutError" });
    }
    const fallback = (await patientMessages(db, session.id)).at(-1);
    expect(fallback?.body).toBe(prompts.time);
    expect(fallback?.metadata?.scheduling).toMatchObject({ date, doctorId: "amara-vale", next: "time" });
    expect(fallback?.metadata?.proposal).toBeUndefined();
    const [lastEvent] = await db.select().from(auditEvents)
      .where(eq(auditEvents.sessionId, session.id)).orderBy(desc(auditEvents.id)).limit(1);
    expect(lastEvent).toMatchObject({ event: "agent.collect_appointment_details", outcome: "model_fallback" });
    expect(await db.select().from(proposals).where(eq(proposals.sessionId, session.id))).toHaveLength(0);

    await handleChat(db, session, "11:30");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const recovered = (await patientMessages(db, session.id)).at(-1);
    expect(recovered?.metadata?.proposal).toMatchObject({ action: "book", date, time: "11:30" });
    expect(await db.select().from(appointments).where(eq(appointments.sessionId, session.id))).toHaveLength(0);
  });
});
