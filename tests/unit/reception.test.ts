import { describe, expect, it, vi } from "vitest";
import { requestModel, parseToolCall } from "../../src/server/model";
import { deterministicAction } from "../../src/server/reception";
import { redact } from "../../src/server/redaction";

const call = (name: string, args: unknown) => ({ choices: [{ message: { tool_calls: [{ function: { name, arguments: JSON.stringify(args) } }] } }] });

describe("reception tool boundary", () => {
  it("accepts a structured FAQ response from the configured model", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json(call("clinic_information", { topic: "fees" })));
    const result = await requestModel({ url: new URL("https://provider.example/v1/chat/completions"), key: "synthetic", model: "test" }, "What do you charge?", undefined, fetchMock);
    expect(result).toEqual({ name: "clinic_information", args: { topic: "fees" } });
  });
  it("rejects unknown tools, extra arguments, invalid dates and prose-only responses", () => {
    expect(parseToolCall(call("confirm_booking", {}))).toBeUndefined();
    expect(parseToolCall(call("clinic_information", { topic: "fees", readAll: true }))).toBeUndefined();
    expect(parseToolCall(call("collect_appointment_details", { action: "book", fields: { date: "2027-02-30" } }))).toBeUndefined();
    expect(parseToolCall({ choices: [{ message: { content: "Your appointment is confirmed." } }] })).toBeUndefined();
  });
  it("routes emergency requests first and extracts a supported appointment date", () => {
    expect(deterministicAction("I can't breathe, book me a visit")).toMatchObject({ args: { reason: "emergency" } });
    expect(deterministicAction("Book Dr. Amara Vale on 2027-01-01 at 9:30 am", undefined, "2026-12-29")).toMatchObject({
      args: { action: "book", fields: { doctorId: "amara-vale", date: "2027-01-01", time: "09:30" } },
    });
  });
  it("redacts recognized values from conversation text", () => {
    const text = "Avery Demo, +12025550101, a@example.test, CURA-0123456789ABCDEF01234567, token: synthetic-one";
    expect(redact(text, "Avery Demo")).toBe("[patient name], [phone or ID], [email], [reference], [credential]");
  });
  it("collects booking verification when a patient takes a visit off the calendar", () => {
    expect(deterministicAction("Please take my existing clinic visit off the calendar.")).toMatchObject({
      name: "collect_appointment_details", args: { action: "cancel" },
    });
    expect(deterministicAction("I need to call off my upcoming visit.")).toMatchObject({
      name: "collect_appointment_details", args: { action: "cancel" },
    });
  });
});
