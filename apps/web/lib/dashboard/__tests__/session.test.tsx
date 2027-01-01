import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { it, expect, vi } from "vitest";
import { AdminProvider, type AdminContextValue } from "../admin-context";
import { DashboardSession, retryTimeoutOnce, usePageState } from "../session";
import { dashboardOptions, useDashboardQuery } from "../use-dashboard-query";
import { fetchMembers } from "../queries";

vi.mock("../queries", () => ({
  fetchMembers: vi.fn(async () => []),
  fetchGroups: vi.fn(),
  fetchInsights: vi.fn(),
  fetchOverview: vi.fn(),
  fetchPendingRequestsForChart: vi.fn(),
  fetchFollowUps: vi.fn(),
}));
const admin = {
  userId: "one",
  churchId: "home",
  serviceId: "morning",
} as AdminContextValue;

it("reuses fresh reads and separates user, church and service scopes", async () => {
  const client = new QueryClient();
  const options = dashboardOptions(admin, fetchMembers);
  await Promise.all([
    client.prefetchQuery(options),
    client.fetchQuery(options),
  ]);
  await client.fetchQuery(options);
  expect(fetchMembers).toHaveBeenCalledTimes(1);
  for (const key of ["churchId", "userId", "serviceId"]) {
    expect(
      client.getQueryData(
        dashboardOptions({ ...admin, [key]: "other" }, fetchMembers).queryKey,
      ),
    ).toBeUndefined();
  }
  await client.invalidateQueries();
  await client.fetchQuery(options);
  expect(fetchMembers).toHaveBeenCalledTimes(2);
  client.clear();
});

function Members() {
  const [filter, setFilter] = usePageState("filter", "all");
  const query = useDashboardQuery(fetchMembers);
  return (
    <button onClick={() => setFilter("new")}>
      {query.status}-{filter}
    </button>
  );
}
it("returns instantly with the same view and discards it on a scope switch", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  const render = (show: boolean, key = "home") =>
    root.render(
      <AdminProvider value={{ ...admin, churchId: key }}>
        <DashboardSession key={key}>{show && <Members />}</DashboardSession>
      </AdminProvider>,
    );
  try {
    vi.mocked(fetchMembers).mockClear();
    await act(async () => {
      render(true);
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(host.textContent).toBe("ready-all");
    act(() => host.querySelector("button")!.click());
    act(() => render(false));
    act(() => render(true));
    expect(host.textContent).toBe("ready-new");
    expect(fetchMembers).toHaveBeenCalledTimes(1);
    act(() => render(true, "other"));
    expect(host.textContent).toBe("loading-all");
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

it("keeps stale results on screen while revisiting and refreshes in the background", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  const render = (show: boolean) =>
    root.render(
      <AdminProvider value={admin}>
        <DashboardSession>{show && <Members />}</DashboardSession>
      </AdminProvider>,
    );
  try {
    vi.mocked(fetchMembers).mockClear();
    await act(async () => {
      render(true);
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    act(() => render(false));
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + 121_000);
    act(() => render(true));
    expect(host.textContent).toBe("ready-all");
    expect(fetchMembers).toHaveBeenCalledTimes(2);
  } finally {
    act(() => root.unmount());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

it.each([
  ["a statement timeout once", "57014", "ready-all", 2],
  ["no access error", "42501", "error-all", 1],
])("retries %s", async (_name, code, text, reads) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    vi.mocked(fetchMembers).mockClear();
    vi.mocked(fetchMembers).mockRejectedValueOnce({ code });
    await act(async () => {
      root.render(
        <AdminProvider value={admin}>
          <DashboardSession>
            <Members />
          </DashboardSession>
        </AdminProvider>,
      );
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(host.textContent).toBe(text);
    expect(fetchMembers).toHaveBeenCalledTimes(reads);
  } finally {
    act(() => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it("gives up after the second timeout", () => {
  expect(retryTimeoutOnce(0, { code: "57014" })).toBe(true);
  expect(retryTimeoutOnce(1, { code: "57014" })).toBe(false);
});
