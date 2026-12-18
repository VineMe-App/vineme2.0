import { describe, expect, it } from "vitest";
import { compareByAttention, getFollowUpCounts } from "@/lib/dashboard/follow-up-utils";
import type { FollowUpState } from "@/lib/dashboard/types";

const people = (...states: FollowUpState[]) =>
  states.map((followUp) => ({ followUp }));
const inWords = (...states: FollowUpState[]) =>
  getFollowUpCounts(people(...states)).map(({ count, label }) => `${count} ${label}`);

describe("getFollowUpCounts", () => {
  it("puts needs attention first, then on track, then needs first contact", () => {
    expect(inWords("needs_first_contact", "on_track", "needs_attention")).toEqual([
      "1 needs attention",
      "1 on track",
      "1 needs first contact",
    ]);
  });

  it("leaves out states with nobody in them", () => {
    expect(inWords("on_track", "on_track")).toEqual(["2 on track"]);
    expect(inWords()).toEqual([]);
  });

  it("agrees with the number", () => {
    expect(
      inWords("needs_attention", "needs_attention", "needs_first_contact", "needs_first_contact"),
    ).toEqual(["2 need attention", "2 need first contact"]);
  });
});

describe("compareByAttention", () => {
  it("sorts by needing attention, then pending, then name", () => {
    const groups = [
      { name: "Quiet", needAttention: 0, pending: 0 },
      { name: "Busy", needAttention: 0, pending: 5 },
      { name: "Walking", needAttention: 2, pending: 2 },
      { name: "Baking", needAttention: 2, pending: 2 },
      { name: "Prayer", needAttention: 2, pending: 4 },
    ];
    expect(groups.sort(compareByAttention).map((group) => group.name)).toEqual([
      "Prayer",
      "Baking",
      "Walking",
      "Busy",
      "Quiet",
    ]);
  });
});
