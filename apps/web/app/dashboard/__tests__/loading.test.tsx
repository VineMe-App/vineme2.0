import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import OverviewPage from "../page";

const query = vi.hoisted(() => vi.fn());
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
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  const loading = { status: "loading", data: null };
  const overview = { status: "ready", data: { members: [], totalPeople: 0 } };
  const chart = { status: "ready", data: [] };
  try {
    for (const [a, b] of [
      [loading, loading],
      [overview, loading],
      [loading, chart],
    ]) {
      query.mockReturnValueOnce(a).mockReturnValueOnce(b);
      act(() => root.render(<OverviewPage />));
      expect(host.querySelectorAll('[role="status"]')).toHaveLength(1);
      expect(host.querySelectorAll("circle")).toHaveLength(6);
      expect(host.textContent).not.toContain("Total users");
      expect(host.textContent).not.toContain("Chart");
    }
    query.mockReturnValueOnce(overview).mockReturnValueOnce(chart);
    act(() => root.render(<OverviewPage />));
    expect(host.querySelector('[role="status"]')).toBeNull();
    expect(host.textContent).toContain("Total users0");
    expect(host.textContent).toContain("Chart");
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
