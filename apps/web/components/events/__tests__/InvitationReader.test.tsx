import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InvitationReader } from "../InvitationReader";

const { rpc, onAuthStateChange } = vi.hoisted(() => ({
  rpc: vi.fn(),
  onAuthStateChange: vi.fn(),
}));
vi.mock("@/lib/supabase/client", () => ({
  isSupabaseConfigured: () => true,
  createBrowserSupabaseClient: () => ({ rpc, auth: { onAuthStateChange } }),
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("invitation access", () => {
  let el: HTMLDivElement;
  let root: Root;
  let changeSession: (event: string, session: object | null) => void;

  beforeEach(async () => {
    vi.useFakeTimers();
    el = document.createElement("div");
    root = createRoot(el);
    onAuthStateChange.mockImplementation((callback) => {
      changeSession = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    await act(async () => root.render(<InvitationReader id="example" />));
  });

  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  async function request(session: object | null, data: object | null) {
    rpc.mockReturnValueOnce({ maybeSingle: async () => ({ data }) });
    await act(async () => {
      changeSession("SIGNED_IN", session);
      await vi.runOnlyPendingTimersAsync();
    });
  }

  const event = {
    title: "Midweek supper",
    host_name: "Test host",
    starts_at: "2027-01-04T18:00:00Z",
    audience: "church",
    venue: "Private hall",
  };

  it("shows only the published fields returned to this session", async () => {
    await request(null, null);
    expect(el.textContent).toContain("Invitation unavailable");
    expect(el.textContent).not.toContain(event.venue);
    await request({}, event);
    expect(rpc).toHaveBeenCalledWith("get_event_invitation", {
      event_id: "example",
    });
    expect(el.textContent).toContain(event.host_name);
    expect(el.textContent).toContain(event.venue);
    await request(null, null);
    expect(el.textContent).not.toContain(event.venue);
  });

  it("ignores a private response that arrives after sign-out", async () => {
    let complete!: (value: object) => void;
    const pending = new Promise((resolve) => {
      complete = resolve;
    });
    rpc.mockReturnValueOnce({ maybeSingle: () => pending });
    await act(async () => {
      changeSession("SIGNED_IN", {});
      await vi.runOnlyPendingTimersAsync();
    });
    await request(null, null);
    await act(async () => complete({ data: event }));
    expect(el.textContent).toContain("Invitation unavailable");
    expect(el.textContent).not.toContain(event.venue);
  });
});
