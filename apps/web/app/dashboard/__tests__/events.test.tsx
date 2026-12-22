import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import EventsPage from "../events/page";

const order = vi.hoisted(() => vi.fn());
vi.mock("@/lib/dashboard/admin-context", () => ({
  useAdmin: () => ({
    churchName: "Test church",
    churchId: "host",
    homeChurchId: "host",
    userId: "admin",
    supabase: {
      from: () => ({ select: () => ({ eq: () => ({ order }) }) }),
    },
  }),
}));

it("blocks creation until the dashboard can read Events, including after a failed load", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const host = document.createElement("div");
  const root = createRoot(host);
  const button = (text: string) =>
    Array.from(host.querySelectorAll("button")).find(
      (element) => element.textContent === text,
    )!;
  let rejectRead!: (value: object) => void;
  order.mockReturnValueOnce(new Promise((resolve) => (rejectRead = resolve)));
  order.mockResolvedValueOnce({ data: [], error: null });
  try {
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <EventsPage />
        </QueryClientProvider>,
      );
    });
    expect(button("Create event").disabled).toBe(true);
    await act(async () => {
      rejectRead({ error: { code: "PGRST205" } });
      await vi.waitFor(() => expect(client.isFetching()).toBe(0));
    });
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      "database",
    );
    expect(button("Create event").disabled).toBe(true);
    await act(async () => {
      button("Try again").click();
      await vi.waitFor(() => expect(client.isFetching()).toBe(0));
    });
    expect(button("Create event").disabled).toBe(false);
    expect(host.textContent).toContain("No events yet");
  } finally {
    act(() => root.unmount());
    client.clear();
    vi.unstubAllGlobals();
  }
});
