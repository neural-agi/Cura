import { describe, expect, it } from "vitest";
import { doctorFixtures, syntheticPatients } from "../../src/clinic";

describe("staging fixtures", () => {
  it("provides three distinct doctors and reserved test numbers", () => {
    expect(new Set(doctorFixtures.map((doctor) => doctor.specialty)).size).toBe(3);
    expect(new Set(doctorFixtures.map((doctor) => doctor.fee)).size).toBe(3);
    expect(syntheticPatients.every(({ phone }) => /^\+120255501\d{2}$/.test(phone))).toBe(true);
  });
});
