import { describe, expect, it } from "vitest";
import {
  getCardWording,
  ukDaysBetween,
} from "@/lib/dashboard/follow-up-wording";
import { formatPhone } from "@/lib/dashboard/phone";

// 17 Dec 2026, 10:00 in London (GMT).
const now = Date.parse("2026-12-17T10:00:00Z");

describe("ukDaysBetween", () => {
  it("counts calendar days in UK time, not 24-hour blocks", () => {
    expect(ukDaysBetween("2026-12-16T23:30:00Z", now)).toBe(1);
    expect(ukDaysBetween("2026-12-17T00:10:00Z", now)).toBe(0);
  });

  it("uses BST in summer", () => {
    // 23:30 UTC on 30 June is 00:30 on 1 July in London.
    expect(ukDaysBetween("2026-06-30T23:30:00Z", Date.parse("2026-07-01T09:00:00Z"))).toBe(0);
  });
});

describe("getCardWording", () => {
  const base = { requestedAt: "2026-12-12T09:00:00Z", stageAt: null, lastActionAt: null };

  it("says how long with no contact, counted from the request", () => {
    expect(getCardWording({ ...base, stage: 0 }, now)).toBe("No contact in 5 days");
    expect(getCardWording({ ...base, stage: 0, requestedAt: "2026-12-16T09:00:00Z" }, now)).toBe(
      "No contact in 1 day",
    );
    expect(getCardWording({ ...base, stage: 0, requestedAt: "2026-12-17T08:00:00Z" }, now)).toBe(
      "Requested today",
    );
  });

  it("says when the stage was reached", () => {
    expect(getCardWording({ ...base, stage: 1, stageAt: "2026-12-17T08:00:00Z" }, now)).toBe(
      "Reached out today",
    );
    expect(getCardWording({ ...base, stage: 2, stageAt: "2026-12-16T08:00:00Z" }, now)).toBe(
      "Spoken to yesterday",
    );
    expect(getCardWording({ ...base, stage: 3, stageAt: "2026-12-14T08:00:00Z" }, now)).toBe(
      "Attended 3 days ago",
    );
  });

  it("adds a later update that reset the clock", () => {
    expect(
      getCardWording(
        {
          ...base,
          stage: 1,
          stageAt: "2026-12-05T08:00:00Z",
          lastActionAt: "2026-12-14T08:00:00Z",
        },
        now,
      ),
    ).toBe("Reached out 12 days ago, updated 3 days ago");
  });

  it("doesn't repeat an update on the same day as the stage", () => {
    expect(
      getCardWording(
        {
          ...base,
          stage: 1,
          stageAt: "2026-12-14T08:00:00Z",
          lastActionAt: "2026-12-14T18:00:00Z",
        },
        now,
      ),
    ).toBe("Reached out 3 days ago");
  });

  it("is honest when the stage date wasn't recorded", () => {
    expect(getCardWording({ ...base, stage: 2 }, now)).toBe("Spoken to, date not recorded");
  });
});

describe("formatPhone", () => {
  it("formats UK mobiles and London numbers", () => {
    expect(formatPhone("447700900123")).toBe("+44 7700 900123");
    expect(formatPhone("+44 7700 900123")).toBe("+44 7700 900123");
    expect(formatPhone("442079460000")).toBe("+44 20 7946 0000");
  });

  it("leaves other numbers alone apart from the +", () => {
    expect(formatPhone("15551234567")).toBe("+15551234567");
  });
});
