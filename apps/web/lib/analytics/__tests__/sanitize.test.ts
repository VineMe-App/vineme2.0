import { describe, expect, it } from "vitest";
import {
  referrerOrigin,
  sanitizeEvent,
  sanitizeHeatmapData,
  stripQueryAndHash,
} from "../sanitize";

describe("stripQueryAndHash", () => {
  it("removes query strings and fragments", () => {
    expect(
      stripQueryAndHash("https://vineme.app/find?church=st-somewhere&email=a%40b.com#top"),
    ).toBe("https://vineme.app/find");
  });

  it("leaves non-strings alone", () => {
    expect(stripQueryAndHash(undefined)).toBeUndefined();
  });
});

describe("referrerOrigin", () => {
  it("keeps only the origin", () => {
    expect(referrerOrigin("https://example.com/some/path?q=name")).toBe(
      "https://example.com",
    );
  });

  it("keeps $direct", () => {
    expect(referrerOrigin("$direct")).toBe("$direct");
  });
});

describe("sanitizeEvent", () => {
  it("cleans event, $set and $set_once URLs", () => {
    const event = sanitizeEvent({
      properties: {
        $current_url: "https://vineme.app/reset?code=123",
        $referrer: "https://mail.example.com/inbox/42",
        $set_once: { $initial_current_url: "https://vineme.app/?ref=abc" },
      },
      $set: { $current_url: "https://vineme.app/login?next=/dashboard" },
    });
    expect(event?.properties?.$current_url).toBe("https://vineme.app/reset");
    expect(event?.properties?.$referrer).toBe("https://mail.example.com");
    expect(
      (event?.properties?.$set_once as Record<string, unknown>).$initial_current_url,
    ).toBe("https://vineme.app/");
    expect(event?.$set?.$current_url).toBe("https://vineme.app/login");
  });

  it("drops heatmap events that only cover the dashboard", () => {
    expect(
      sanitizeEvent({
        event: "$$heatmap",
        properties: {
          $heatmap_data: { "https://vineme.app/dashboard/members?id=1": [{ x: 1 }] },
        },
      }),
    ).toBeNull();
  });
});

describe("sanitizeHeatmapData", () => {
  it("cleans URLs and keeps public pages only", () => {
    expect(
      sanitizeHeatmapData({
        "https://vineme.app/find?church=x": [{ x: 1 }],
        "https://vineme.app/find#top": [{ x: 2 }],
        "https://vineme.app/dashboard": [{ x: 3 }],
      }),
    ).toEqual({ "https://vineme.app/find": [{ x: 1 }, { x: 2 }] });
  });
});

it("keeps invitation URLs out of page views, initial properties and heatmaps", () => {
  const link = "https://vineme.app/events/private-id";
  expect(sanitizeEvent({properties: {$current_url:link}})).toBeNull();
  expect(sanitizeEvent({properties: {$pathname:"/events/private-id"}})).toBeNull();
  expect(sanitizeEvent({$set_once:{$initial_current_url:link}})).toEqual({$set_once:{}});
  expect(sanitizeHeatmapData({[link]:[{}]})).toBeNull();
});
