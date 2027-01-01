import { act } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminContextValue } from "@/lib/dashboard/admin-context";
import type { FollowUp } from "@/lib/dashboard/types";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const mockAdmin = {
  supabase: {},
  userId: "admin-1",
  firstName: "Sam",
  fullName: "Sam Admin",
  avatarUrl: null,
  churchId: "church-1",
  churchName: "St Jude",
  churches: [{ id: "church-1", name: "St Jude" }],
  switchChurch: () => {},
  serviceId: null,
  serviceName: null,
} as unknown as AdminContextValue;

const fetchFollowUpByIdMock = vi.fn();
const fetchFollowUpsMock = vi.fn();
const fetchContactPhoneMock = vi.fn();

vi.mock("@/lib/dashboard/admin-context", () => ({
  useAdmin: () => mockAdmin,
}));

vi.mock("@/lib/dashboard/queries", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchFollowUpById: (...args: unknown[]) => fetchFollowUpByIdMock(...args),
  fetchFollowUps: (...args: unknown[]) => fetchFollowUpsMock(...args),
  fetchContactPhone: (...args: unknown[]) => fetchContactPhoneMock(...args),
}));

vi.mock("@/components/dashboard/FollowUpSheet", () => ({
  FollowUpSheet: ({
    person,
    open,
    onRefresh,
  }: {
    person: FollowUp | null;
    open: boolean;
    onRefresh: () => Promise<unknown>;
  }) =>
    open && person ? (
      <div data-testid="follow-up-sheet">
        <span>{person.name}</span>
        <span>{person.phone}</span>
        <span>{person.progress.reachedOut}</span>
        <span>{(person.history ?? []).map((entry) => entry.text).join("|")}</span>
        <button type="button" onClick={() => void onRefresh()}>
          Refresh
        </button>
      </div>
    ) : null,
}));

import { FollowUpReview } from "@/components/dashboard/FollowUpReview";

const sampleFollowUp: FollowUp = {
  id: "req-42",
  userId: "user-42",
  name: "Alex Smith",
  avatarUrl: null,
  group: "North Alpha",
  groupId: "group-1",
  leader: "Jordan",
  requestedOn: "1 Apr",
  requestedAt: "2026-04-01T10:00:00.000Z",
  requestedDaysAgo: 19,
  followUp: "on_track",
  phone: "",
  progress: {
    reachedOut: "2 Apr",
    invited: null,
    attended: null,
  },
  history: [
    {
      at: "2026-04-02T10:00:00.000Z",
      kind: "note",
      text: "Sent welcome message",
    },
  ],
};

describe("FollowUpReview", () => {
  let container: HTMLDivElement;
  let root: Root;
  let client: QueryClient;
  const review = (props: React.ComponentProps<typeof FollowUpReview>) => (
    <QueryClientProvider client={client}>
      <FollowUpReview {...props} />
    </QueryClientProvider>
  );

  beforeEach(() => {
    vi.clearAllMocks();
    client = new QueryClient();
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("loads one request via fetchFollowUpById and looks up its phone number", async () => {
    fetchFollowUpByIdMock.mockResolvedValue(sampleFollowUp);
    fetchContactPhoneMock.mockResolvedValue("+44 7700 900123");
    const onClose = vi.fn();

    await act(async () => {
      root.render(review({ requestId: "req-42", onClose }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchFollowUpByIdMock).toHaveBeenCalledTimes(1);
    expect(fetchFollowUpByIdMock).toHaveBeenCalledWith(mockAdmin, "req-42");
    expect(fetchFollowUpsMock).not.toHaveBeenCalled();
    expect(fetchContactPhoneMock).toHaveBeenCalledWith(mockAdmin, "user-42");
    expect(onClose).not.toHaveBeenCalled();

    const sheet = container.querySelector('[data-testid="follow-up-sheet"]');
    expect(sheet?.textContent).toContain("Alex Smith");
    expect(sheet?.textContent).toContain("+44 7700 900123");
    expect(sheet?.textContent).toContain("2 Apr");
    expect(sheet?.textContent).toContain("Sent welcome message");
  });

  it("closes when fetchFollowUpById returns null", async () => {
    fetchFollowUpByIdMock.mockResolvedValue(null);
    const onClose = vi.fn();

    await act(async () => {
      root.render(review({ requestId: "req-missing", onClose }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchFollowUpByIdMock).toHaveBeenCalledWith(mockAdmin, "req-missing");
    expect(fetchContactPhoneMock).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="follow-up-sheet"]')).toBeNull();
  });

  it("loads the request, the dashboard and the caller's data again after a save", async () => {
    fetchFollowUpByIdMock.mockResolvedValueOnce(sampleFollowUp);
    fetchContactPhoneMock.mockResolvedValue("+44 7700 900123");
    const onSaved = vi.fn();
    const invalidate = vi.spyOn(client, "invalidateQueries");

    await act(async () => {
      root.render(review({ requestId: "req-42", onClose: vi.fn(), onSaved }));
    });
    fetchFollowUpByIdMock.mockResolvedValueOnce({
      ...sampleFollowUp,
      progress: { ...sampleFollowUp.progress, reachedOut: "9 Apr" },
    });
    await act(async () => container.querySelector("button")?.click());

    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["dashboard"] });
    const sheet = container.querySelector('[data-testid="follow-up-sheet"]');
    expect(sheet?.textContent).toContain("9 Apr");
    expect(sheet?.textContent).toContain("+44 7700 900123");
  });
});
