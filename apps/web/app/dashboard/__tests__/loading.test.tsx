import { fetchOverview } from "@/lib/dashboard/queries";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import OverviewPage from "../page";

const query = vi.hoisted(() => vi.fn());
const overviewData = (totalPeople: number) => ({
  totalPeople,
  needsHelp: 0,
  pendingRequests: 0,
  needAttention: 0,
  groups: 0,
  groupsAtCapacity: 0,
  thisWeek: { newRequests: 0, resolved: 0, signUps: 0 },
  mostOpen: [],
});
vi.mock("@/lib/dashboard/admin-context", () => ({ useAdmin: () => ({}) }));
vi.mock("@/lib/dashboard/use-dashboard-query", () => ({
  useDashboardQuery: query,
}));
vi.mock("@/lib/dashboard/queries", () => ({
  fetchOverview: vi.fn(),
  fetchPendingRequestsForChart: vi.fn(),
}));
vi.mock("@/components/dashboard/MemberSheet", () => ({
  MemberSheet: () => null,
}));
vi.mock("@/components/dashboard/MemberTableRow", () => ({
  MemberTableRow: () => null,
}));
vi.mock("@/components/dashboard/PendingRequestsChart", () => ({
  PendingRequestsChart: () => <div>Chart</div>,
}));

it("shows a single Circle until both Overview queries settle", () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  const loading = { status: "loading", data: null };
  const overview = { status: "ready", data: overviewData(0) };
  const chart = { status: "ready", data: [] };
  try {
    for (const [a, b] of [
      [loading, loading],
      [overview, loading],
      [loading, chart],
    ]) {
      query.mockImplementation((fn) => (fn === fetchOverview ? a : b));
      act(() => root.render(<OverviewPage />));
      if (a === loading && b === loading) {
        act(() => {
          vi.advanceTimersByTime(249);
        });
        expect(host.querySelector("svg")).toBeNull();
        act(() => {
          vi.advanceTimersByTime(1);
        });
      }
      expect(host.querySelectorAll('[role="status"]')).toHaveLength(1);
      expect(host.querySelectorAll("circle")).toHaveLength(6);
      expect(host.textContent).not.toContain("Total members");
      expect(host.textContent).not.toContain("Chart");
    }
    query.mockImplementation((fn) => (fn === fetchOverview ? overview : chart));
    act(() => root.render(<OverviewPage />));
    expect(host.querySelectorAll("circle")).toHaveLength(6);
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(host.querySelector('[role="status"]')).toBeNull();
    expect(host.textContent).toContain("Total members0");
    expect(host.textContent).toContain("Chart");
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});

it("skips the loader for a quick response and cancels its delayed appearance", () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    query.mockReturnValue({ status: "loading", data: null });
    act(() => root.render(<OverviewPage />));
    act(() => {
      vi.advanceTimersByTime(120);
    });
    query.mockImplementation((fn) => ({
      status: "ready",
      data: fn === fetchOverview ? overviewData(1) : [],
    }));
    act(() => root.render(<OverviewPage />));
    expect(host.textContent).toContain("Total members1");
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(host.querySelector('[role="status"]')).toBeNull();
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
