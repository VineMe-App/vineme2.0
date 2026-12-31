// This test builds its own JSDOM window, so run it in the node environment.
// @vitest-environment node
import assert from "node:assert/strict";
import { afterAll, beforeAll, describe, it } from "vitest";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { GroupsTab } from "@/components/dashboard/insights/GroupsTab";
import type { DateRange, InsightsFilters } from "@/lib/dashboard/insights-filters";
import type {
  InsightsData,
  InsightsGroup,
  InsightsRequest,
} from "@/lib/dashboard/types";

let dom: JSDOM;
let container: HTMLDivElement;
let root: Root;

beforeAll(() => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/dashboard/insights",
  });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    Node: dom.window.Node,
    SVGElement: dom.window.SVGElement,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  container = dom.window.document.getElementById("root") as HTMLDivElement;
  root = createRoot(container);
});

afterAll(() => {
  act(() => {
    root.unmount();
  });
  dom.window.close();
});

function createTrackedArray<T>(items: T[]) {
  let elementReads = 0;
  const proxy = new Proxy(items, {
    get(target, prop, receiver) {
      if (typeof prop === "string" && /^\d+$/.test(prop)) {
        elementReads += 1;
      }
      return Reflect.get(target, prop, receiver);
    },
  });
  return {
    proxy,
    getReads: () => elementReads,
    reset: () => {
      elementReads = 0;
    },
  };
}

describe("GroupsTab memoization regression", () => {
  it("does not re-run request aggregation or the whole church row when sort or chart state changes", () => {
    const groups: InsightsGroup[] = [
      { id: "g1", name: "Alpha", atCapacity: false },
      { id: "g2", name: "Beta", atCapacity: false },
    ];
    const baseRequests: InsightsRequest[] = [
      ...Array.from({ length: 6 }, (_, i) => ({
        groupId: "g1",
        isNewcomer: i % 2 === 0,
        status: "active",
        requestedAt: `2026-03-${String(10 + i).padStart(2, "0")}T10:00:00Z`,
        archivedAt: null,
        archiveReason: null,
        followUp: null,
        reachedOn: {
          reachedOut: `2026-03-${String(11 + i).padStart(2, "0")}`,
          spokenTo: `2026-03-${String(12 + i).padStart(2, "0")}`,
          attended: `2026-03-${String(15 + i).padStart(2, "0")}`,
        },
        inTime: {
          reachedOut: "hit" as const,
          spokenTo: "hit" as const,
          attended: "hit" as const,
        },
      })),
      ...Array.from({ length: 5 }, (_, i) => ({
        groupId: "g2",
        isNewcomer: false,
        status: "pending",
        requestedAt: `2026-03-${String(10 + i).padStart(2, "0")}T10:00:00Z`,
        archivedAt: null,
        archiveReason: null,
        followUp: "needs_attention" as const,
        reachedOn: {
          reachedOut: `2026-03-${String(12 + i).padStart(2, "0")}`,
          spokenTo: null,
          attended: null,
        },
        inTime: {
          reachedOut: "miss" as const,
          spokenTo: "miss" as const,
          attended: null,
        },
      })),
    ];

    const trackedRequests = createTrackedArray(baseRequests);
    const trackedGroups = createTrackedArray(groups);

    const data: InsightsData = {
      people: [],
      requests: trackedRequests.proxy,
      groups: trackedGroups.proxy,
      measuresAvailable: true,
    };

    const filters: InsightsFilters = {
      tab: "groups",
      who: "everyone",
      range: "12m",
      from: null,
      to: null,
      by: "month",
      group: null,
    };

    const range: DateRange = {
      start: new Date(2026, 0, 1),
      end: new Date(2026, 11, 31, 23, 59, 59, 999),
    };

    act(() => {
      root.render(
        <GroupsTab
          data={data}
          filters={filters}
          range={range}
          onChange={() => {}}
        />,
      );
    });

    // Initial render scans requests once
    assert.ok(trackedRequests.getReads() > 0);
    assert.ok(trackedGroups.getReads() > 0);

    // The first row is always the whole church, whatever the sort.
    const getRowOrder = () =>
      Array.from(container.querySelectorAll("tbody tr"))
        .map((tr) => tr.querySelector("td")?.textContent?.trim())
        .filter((name) => name !== "Whole church");

    // Default sort is needsAttention descending: Beta (5) before Alpha (0)
    assert.equal(
      container.querySelector("tbody tr td")?.textContent?.trim(),
      "Whole church",
    );
    assert.deepEqual(getRowOrder(), ["Beta", "Alpha"]);

    // Click sort header for Requests -> Alpha (6) before Beta (5), ZERO request/group scans
    trackedRequests.reset();
    trackedGroups.reset();
    const sortRequestsBtn = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Sort by Requests"]',
    );
    assert.ok(sortRequestsBtn, "Expected Sort by Requests button");
    act(() => {
      sortRequestsBtn.click();
    });
    assert.deepEqual(getRowOrder(), ["Alpha", "Beta"]);
    assert.equal(trackedRequests.getReads(), 0);
    assert.equal(trackedGroups.getReads(), 0);

    // Toggle sort direction -> Beta before Alpha, still ZERO scans
    act(() => {
      sortRequestsBtn.click();
    });
    assert.deepEqual(getRowOrder(), ["Beta", "Alpha"]);
    assert.equal(trackedRequests.getReads(), 0);
    assert.equal(trackedGroups.getReads(), 0);

    // Reached out is the chart on show from the start
    const chartToggles = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        '[role=tablist][aria-label="Chart by group"] [role=tab]',
      ),
    );
    assert.equal(chartToggles.length, 3, "Expected three chart toggles");
    const [reachedOutToggle, spokenToToggle] = chartToggles;
    assert.equal(reachedOutToggle.getAttribute("aria-selected"), "true");
    assert.equal(spokenToToggle.getAttribute("aria-selected"), "false");

    // Switch chart -> ZERO scans
    act(() => {
      spokenToToggle.click();
    });
    assert.equal(spokenToToggle.getAttribute("aria-selected"), "true");
    assert.equal(reachedOutToggle.getAttribute("aria-selected"), "false");
    assert.equal(trackedRequests.getReads(), 0);
    assert.equal(trackedGroups.getReads(), 0);

    // Pressing the open chart again keeps it open -> still ZERO scans
    act(() => {
      spokenToToggle.click();
    });
    assert.equal(spokenToToggle.getAttribute("aria-selected"), "true");
    assert.equal(trackedRequests.getReads(), 0);
    assert.equal(trackedGroups.getReads(), 0);

    // Re-render with a fresh DateRange instance having identical timestamps -> ZERO scans
    const sameBoundsRange: DateRange = {
      start: new Date(range.start!.getTime()),
      end: new Date(range.end.getTime()),
    };
    act(() => {
      root.render(
        <GroupsTab
          data={data}
          filters={{ ...filters }}
          range={sameBoundsRange}
          onChange={() => {}}
        />,
      );
    });
    assert.equal(trackedRequests.getReads(), 0);
    assert.equal(trackedGroups.getReads(), 0);

    // Changing audience filter to newcomers -> recomputes aggregation
    act(() => {
      root.render(
        <GroupsTab
          data={data}
          filters={{ ...filters, who: "newcomers" }}
          range={sameBoundsRange}
          onChange={() => {}}
        />,
      );
    });
    assert.ok(trackedRequests.getReads() > 0);
  });
});

describe("GroupsTab tints", () => {
  it("marks needs attention and below-average cells in words, not by colour alone", () => {
    const request = (
      groupId: string,
      day: number,
      reachedOut: "hit" | "miss",
      followUp: InsightsRequest["followUp"] = null,
    ): InsightsRequest => ({
      groupId,
      isNewcomer: false,
      status: "pending",
      requestedAt: `2026-03-${String(day).padStart(2, "0")}T10:00:00Z`,
      archivedAt: null,
      archiveReason: null,
      followUp,
      reachedOn: { reachedOut: null, spokenTo: null, attended: null },
      inTime: { reachedOut, spokenTo: null, attended: null },
    });
    // Alpha: all reached out in time. Beta: none, and one needs attention.
    // Church: 6 of 11 = 55%, so only Beta is below it.
    const requests = [
      ...Array.from({ length: 6 }, (_, i) => request("g1", 10 + i, "hit")),
      ...Array.from({ length: 5 }, (_, i) =>
        request("g2", 10 + i, "miss", i === 0 ? "needs_attention" : null),
      ),
    ];
    const data: InsightsData = {
      people: [],
      requests,
      groups: [
        { id: "g1", name: "Alpha", atCapacity: false },
        { id: "g2", name: "Beta", atCapacity: false },
      ],
      measuresAvailable: true,
    };

    act(() => {
      root.render(
        <GroupsTab
          data={data}
          filters={{
            tab: "groups",
            who: "everyone",
            range: "12m",
            from: null,
            to: null,
            by: "month",
            group: null,
          }}
          range={{ start: new Date(2026, 0, 1), end: new Date(2026, 11, 31) }}
          onChange={() => {}}
        />,
      );
    });

    const rowText = (name: string) =>
      Array.from(container.querySelectorAll("tbody tr")).find(
        (tr) => tr.querySelector("td")?.textContent?.trim() === name,
      )?.textContent ?? "";

    assert.match(rowText("Whole church"), /55%/);
    assert.match(rowText("Whole church"), /6 of 11/);
    assert.match(rowText("Beta"), /Below church average/);
    assert.match(rowText("Beta"), /1 needs attention/);
    assert.doesNotMatch(rowText("Alpha"), /Below church average|need/);
    // No rank numbers any more.
    assert.equal(container.querySelector("sup"), null);
  });
});
