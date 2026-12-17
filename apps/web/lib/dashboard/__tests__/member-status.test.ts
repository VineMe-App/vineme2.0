import { describe, expect, it } from "vitest";
import {
  furthestStageLabel,
  groupsLabel,
  morePendingLabel,
} from "@/lib/dashboard/member-status";

describe("furthestStageLabel", () => {
  it("uses the glossary's words", () => {
    expect(furthestStageLabel("connected")).toBe("Connected");
    expect(furthestStageLabel("spoken_to")).toBe("Spoken to");
    expect(furthestStageLabel("not_contacted")).toBe("Not contacted");
    expect(furthestStageLabel("no_requests")).toBe("No requests");
  });
});

describe("morePendingLabel", () => {
  it("counts open requests beyond the one the stage describes", () => {
    expect(morePendingLabel({ furthestStage: "reached_out", pendingRequests: 1 })).toBeNull();
    expect(morePendingLabel({ furthestStage: "reached_out", pendingRequests: 2 })).toBe(
      "+1 more request pending",
    );
    expect(morePendingLabel({ furthestStage: "spoken_to", pendingRequests: 4 })).toBe(
      "+3 more requests pending",
    );
  });

  it("counts every open request when the stage isn't a pending one", () => {
    expect(morePendingLabel({ furthestStage: "connected", pendingRequests: 0 })).toBeNull();
    expect(morePendingLabel({ furthestStage: "connected", pendingRequests: 1 })).toBe(
      "1 request pending",
    );
    expect(morePendingLabel({ furthestStage: "connected", pendingRequests: 2 })).toBe(
      "2 requests pending",
    );
  });
});

describe("groupsLabel", () => {
  it("shows the count, then the names, cut off if long", () => {
    expect(groupsLabel([])).toBe("None");
    expect(groupsLabel(["Walking"])).toBe("1 · Walking");
    expect(groupsLabel(["Outreach Connect", "Central London Students"])).toBe(
      "2 · Outreach Connect, Central Lo…",
    );
  });
});
