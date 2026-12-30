import { describe, expect, it } from "vitest";
import { clinicDay, displayAppointmentDate } from "../../src/appointment-date";
import { readAppointmentDate, readAppointmentTime } from "../../src/server/appointment-language";
import { deterministicAction } from "../../src/server/reception";

describe("Paperfern scheduling language", () => {
  const today = "2026-12-29";
  it("uses the clinic day at the IST midnight boundary", () => {
    expect(clinicDay(new Date("2026-12-29T18:29:00Z"))).toBe("2026-12-29");
    expect(clinicDay(new Date("2026-12-29T18:30:00Z"))).toBe("2026-12-30");
  });

  it("resolves supported relative days and varies the display year", () => {
    expect(readAppointmentDate("tomorrow", today).date).toBe("2026-12-30");
    expect(readAppointmentDate("day after tomorrow", today).date).toBe("2026-12-31");
    expect(readAppointmentDate("next Monday", today).date).toBe("2027-01-04");
    expect(readAppointmentDate("this Saturday", today).date).toBe("2027-01-02");
    expect(readAppointmentDate("next week", today)).toEqual({ date: "2027-01-04", through: "2027-01-10" });
    const now = new Date("2026-12-29T12:00:00Z");
    expect(displayAppointmentDate("2026-12-30", now)).toBe("Wednesday, 30 December");
    expect(displayAppointmentDate("2027-01-04", now)).toBe("Monday, 4 January 2027");
  });

  it("preserves meaning when a date is invalid or contains conflicting clues", () => {
    expect(readAppointmentDate("03/04", today).problem).toBe("ambiguous_date");
    expect(readAppointmentDate("tomorrow or next Monday", today).problem).toBe("ambiguous_date");
    expect(readAppointmentDate("Thursday, 30 December", today).problem).toBe("ambiguous_date");
    expect(readAppointmentDate("30 February 2027", today).problem).toBe("invalid_date");
    expect(readAppointmentDate("2026-12-28", today).problem).toBe("past_date");
    expect(readAppointmentDate("2027-01-03", today).problem).toBe("closed_day");
    expect(readAppointmentDate("after 90 days", today).problem).toBe("booking_window");
  });

  it("uses time preferences to search, and keeps changes or agreement out of booking mutations", () => {
    expect(readAppointmentTime("after 3pm")).toMatchObject({ after: "15:00" });
    expect(readAppointmentTime("15:00 or 16:00").invalid).toBe(true);
    expect(deterministicAction("earliest available appointment with any available doctor", undefined, today)).toMatchObject({
      name: "find_slots", args: { anyDoctor: true, order: "first" },
    });
    expect(deterministicAction("latest available appointment next week after 3pm", undefined, today)).toMatchObject({
      name: "find_slots", args: { date: "2027-01-04", through: "2027-01-10", after: "15:00", order: "last" },
    });
    expect(deterministicAction("morning", { action: "book", fields: { doctorId: "niko-sen", date: "2027-01-02" } }, today))
      .toMatchObject({ name: "find_slots", args: { period: "morning", doctorId: "niko-sen", date: "2027-01-02" } });
    expect(deterministicAction("can I change my doctor?", undefined, today)).toEqual({ name: "change_doctor" });
    expect(deterministicAction("I changed my mind", undefined, today)).toEqual({ name: "start_over" });
    expect(deterministicAction("yes", undefined, today)).toEqual({ name: "review" });
    expect(deterministicAction("Book Dr. Amara Vale, not tomorrow", undefined, today)).toEqual({ name: "clarify", issue: "ambiguous_date" });
  });
});
