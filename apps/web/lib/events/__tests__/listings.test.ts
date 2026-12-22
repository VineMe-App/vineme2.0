import { describe, expect, it } from "vitest";
import { listingErrorMessage, parseDraft, ukFields } from "../listings";

function draft(values: Record<string, string> = {}) {
  const fields = new FormData();
  for (const [name, value] of Object.entries({
    title: " Lunch ",
    venue: "Hall",
    date: "2027-06-12",
    time: "19:00",
    capacity: "28",
    audience: "church",
    ...values,
  }))
    fields.set(name, value);
  return parseDraft(fields, Date.UTC(2027, 0, 1));
}

describe("free church listings", () => {
  it("stores the UK summer time as an instant and strips untrusted fields", () => {
    expect(draft({ church_id: "other", is_published: "true" })).toEqual({
      title: "Lunch",
      venue: "Hall",
      starts_at: "2027-06-12T18:00:00.000Z",
      audience: "church",
      capacity: 28,
    });
    expect(ukFields(new Date("2027-06-12T23:25:00Z"))).toEqual({
      date: "2027-06-13",
      time: "00:25",
    });
  });
  it("keeps UK winter time in UTC", () => {
    expect(draft({ date: "2027-02-10", audience: "public" })).toMatchObject({
      starts_at: "2027-02-10T19:00:00.000Z",
      audience: "public",
    });
  });
  it.each(["2027-03-28", "2027-10-31"])(
    "rejects a missing or repeated UK hour on %s",
    (date) => {
      expect(draft({ date, time: "01:30" })).toMatch(/clocks change/);
    },
  );
  it.each(["0", "-5", "1.5", "1e2", "2147483648", ""])(
    "rejects capacity %s",
    (capacity) => {
      expect(draft({ capacity })).toMatch(/whole number/);
    },
  );
  it.each<Record<string, string>>([
    { date: "2027-02-30" },
    { date: "2025-01-01" },
    { time: "29:00" },
    { venue: " " },
    { title: " " },
    { audience: "group" },
  ])("rejects invalid details %o", (fields) => {
    expect(typeof draft(fields)).toBe("string");
  });
});

describe("dashboard event errors", () => {
  it.each(["PGRST205", "PGRST204", "42P01", "42703"])(
    "explains missing Events schema on load and save (%s)",
    (code) => {
      for (const action of ["load", "save"] as const)
        expect(listingErrorMessage({ code }, action)).toContain("database");
    },
  );

  it.each([
    ["42501", "church administrator"],
    ["PGRST301", "Sign in again"],
    ["PGRST116", "reopen"],
    ["23514", "reservations"],
  ])("offers a specific recovery for %s", (code, hint) => {
    expect(listingErrorMessage({ code }, "save")).toContain(hint);
  });

  it("keeps private details out of unknown errors and avoids blind retries", () => {
    const error = { code: "unknown", message: "Private address" };
    expect(listingErrorMessage(error, "load")).toContain("connection");
    expect(listingErrorMessage(error, "save")).toContain("duplicate");
    expect(listingErrorMessage(error, "save")).not.toContain(error.message);
  });
});
