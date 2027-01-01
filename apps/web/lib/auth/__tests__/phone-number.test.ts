import { describe, expect, it } from "vitest";
import { toInternationalNumber } from "@/lib/auth/phone-number";

describe("toInternationalNumber", () => {
  it("drops the UK trunk 0 and spacing", () => {
    expect(toInternationalNumber("+44", "07700 900123")).toBe("+447700900123");
    expect(toInternationalNumber("+44", "7700-900-123")).toBe("+447700900123");
  });

  it("keeps Italy's leading 0", () => {
    expect(toInternationalNumber("+39", "06 1234 5678")).toBe("+390612345678");
  });

  it("uses a number typed with its own country code as it is", () => {
    expect(toInternationalNumber("+44", "+1 (415) 555-0100")).toBe("+14155550100");
    expect(toInternationalNumber("+44", "0033 1 23 45 67 89")).toBe("+33123456789");
  });

  it("returns an empty string when there are no digits", () => {
    expect(toInternationalNumber("+44", "  ")).toBe("");
  });
});
