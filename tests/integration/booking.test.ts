import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect, type Database } from "../../src/db/client";
import { doctors } from "../../src/db/schema";
import { doctorFixtures } from "../../src/clinic";
import { decideProposal, lookupBooking, prepareBooking } from "../../src/server/booking";
import { createSession } from "../../src/server/session";

const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)("confirmed appointment transactions (PostgreSQL)", () => {
  let db: Database;
  let close: () => Promise<void>;
  beforeAll(async () => {
    const connection = connect(url!);
    db = connection.db;
    close = () => connection.client.end();
    await db.insert(doctors).values(doctorFixtures).onConflictDoNothing();
  });
  afterAll(async () => { await close?.(); });

  const monday = new Date();
  monday.setUTCDate(monday.getUTCDate() + ((8 - monday.getUTCDay()) % 7 || 7));
  const date = monday.toISOString().slice(0, 10);
  const input = { action: "book", patientName: "Avery Demo", phone: "+12025550101", doctorId: "amara-vale", date, time: "09:00" };

  it("enforces confirmation, session ownership, a unique active slot and repeat-safe writes", async () => {
    const owner = (await createSession(db)).session.id;
    const other = (await createSession(db)).session.id;
    const invalid = await db.transaction((tx) => prepareBooking(tx, owner, { ...input, phone: "12345" }));
    expect(invalid).toMatchObject({ ok: false, code: "invalid" });

    const [a, b] = await Promise.all([owner, other].map((id) => db.transaction((tx) => prepareBooking(tx, id, input))));
    if (!a.ok || !b.ok) throw new Error("Expected two proposals for the same free slot");
    expect(await decideProposal(db, other, a.proposal.id, "confirm")).toMatchObject({ ok: false });
    const results = await Promise.all([decideProposal(db, owner, a.proposal.id, "confirm"), decideProposal(db, other, b.proposal.id, "confirm")]);
    expect(results.map((result) => result.ok).sort()).toEqual([false, true]);
    const winningIndex = results.findIndex((result) => result.ok);
    const result = results[winningIndex];
    const winner = [owner, other][winningIndex];
    const loser = [other, owner][winningIndex];
    const winningProposal = [a.proposal.id, b.proposal.id][winningIndex];
    if (!result.ok || !result.card) throw new Error("Expected a confirmed appointment");
    const verification = { reference: result.card.reference, phone: input.phone };
    expect(await decideProposal(db, winner, winningProposal, "confirm")).toEqual(result);
    expect(await db.transaction((tx) => lookupBooking(tx, loser, verification))).toMatchObject({ ok: false, code: "unverified" });
    expect(await db.transaction((tx) => lookupBooking(tx, winner, { ...verification, phone: "+12025550102" }))).toMatchObject({ ok: false });
    const move = await db.transaction((tx) => prepareBooking(tx, winner, { action: "reschedule", ...verification, date, time: "09:30" }));
    if (!move.ok) throw new Error("Expected a rescheduling proposal");
    expect(await decideProposal(db, winner, move.proposal.id, "confirm")).toMatchObject({ card: { time: "09:30", reference: verification.reference } });

    const contestedTime = "10:00";
    const [contestedMove, competingBooking] = await Promise.all([
      db.transaction((tx) => prepareBooking(tx, winner, { action: "reschedule", ...verification, date, time: contestedTime })),
      db.transaction((tx) => prepareBooking(tx, loser, { ...input, time: contestedTime })),
    ]);
    if (!contestedMove.ok || !competingBooking.ok) throw new Error("Expected two requests for the free reschedule slot");
    const secondBooking = await decideProposal(db, loser, competingBooking.proposal.id, "confirm");
    if (!secondBooking.ok || !secondBooking.card) throw new Error("Expected the new appointment to take the slot");
    const secondReference = secondBooking.card.reference;
    expect(await decideProposal(db, winner, contestedMove.proposal.id, "confirm")).toMatchObject({ ok: false, code: "unavailable" });
    expect(await db.transaction((tx) => lookupBooking(tx, winner, verification))).toMatchObject({ card: { time: "09:30" } });
    const release = await db.transaction((tx) => prepareBooking(tx, loser, {
      action: "cancel", reference: secondReference, phone: input.phone,
    }));
    if (!release.ok) throw new Error("Expected the competing appointment to be cancellable");
    expect(await decideProposal(db, loser, release.proposal.id, "confirm")).toMatchObject({ card: { status: "cancelled" } });

    const cancel = await db.transaction((tx) => prepareBooking(tx, winner, { action: "cancel", ...verification }));
    if (!cancel.ok) throw new Error("Expected a cancellation proposal");
    expect(await decideProposal(db, winner, cancel.proposal.id, "confirm")).toMatchObject({ card: { status: "cancelled" } });
  });
});
