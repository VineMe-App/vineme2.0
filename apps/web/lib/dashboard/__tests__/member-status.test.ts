import { describe, expect, it } from "vitest";
import { furthestStageLabel } from "@/lib/dashboard/member-status";

describe("furthestStageLabel", () => {
  it("uses the glossary's words", () => {
    expect(furthestStageLabel("connected")).toBe("Connected");
    expect(furthestStageLabel("spoken_to")).toBe("Spoken to");
    expect(furthestStageLabel("not_contacted")).toBe("Not contacted");
    expect(furthestStageLabel("no_requests")).toBe("No requests");
  });
});
