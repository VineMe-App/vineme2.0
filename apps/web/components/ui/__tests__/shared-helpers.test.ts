import { avatarColor } from "@vineme/shared/src/avatar-color";
import { COUNTRIES, searchCountries } from "@vineme/shared/src/countries";
import { describe, expect, it } from "vitest";
import { groupCountries } from "@/components/ui/country-code-picker";

describe("avatarColor", () => {
  it("gives the same pair for the same id, so web and mobile match", () => {
    // Pinned values: the mobile app must give these too (#608).
    expect(avatarColor("00000000-0000-0000-0000-000000000001")).toBe(5);
    expect(avatarColor("00000000-0000-0000-0000-000000000002")).toBe(6);
    expect(avatarColor("a3f1c2d4-5b6e-4f70-8a91-b2c3d4e5f607")).toBe(5);
  });

  it("spreads people across all six pairs", () => {
    const counts = new Map<number, number>();
    for (let i = 0; i < 6000; i++) {
      const color = avatarColor(`user-${i}`);
      counts.set(color, (counts.get(color) ?? 0) + 1);
    }
    expect([...counts.keys()].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    for (const count of counts.values()) expect(count).toBeGreaterThan(900);
  });
});

describe("searchCountries", () => {
  const names = (query: string) => searchCountries(query).map((c) => c.name);

  it.each(["England", "Scotland", "Wales", "Northern Ireland", "UK"])(
    "finds the United Kingdom (+44) for %s",
    (query) => {
      const [first] = searchCountries(query);
      expect(first?.name).toBe("United Kingdom");
      expect(first?.dialCode).toBe("+44");
    },
  );

  it("matches part of a name, ignoring case", () => {
    expect(names("zeal")).toEqual(["New Zealand"]);
  });

  it("matches a dialling code with or without the plus", () => {
    expect(names("+44")).toContain("United Kingdom");
    expect(names("61")).toContain("Australia");
  });

  it("returns every country for an empty search", () => {
    expect(searchCountries("  ")).toHaveLength(COUNTRIES.length);
  });

  it("lists popular countries first, then the rest", () => {
    const groups = groupCountries(COUNTRIES);
    expect(groups.map((g) => g.value)).toEqual(["Popular", "All countries"]);
    expect(groups[0].items.map((c) => c.name)).toEqual([
      "United Kingdom",
      "United States",
      "Canada",
      "Australia",
      "New Zealand",
    ]);
  });
});
