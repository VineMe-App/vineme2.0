import { act } from "react";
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

vi.mock("@/lib/dashboard/queries", () => ({
  fetchFollowUpById: (...args: unknown[]) => fetchFollowUpByIdMock(...args),
  fetchFollowUps: (...args: unknown[]) => fetchFollowUpsMock(...args),
  fetchContactPhone: (...args: unknown[]) => fetchContactPhoneMock(...args),
}));

vi.mock("@/components/dashboard/FollowUpSheet", () => ({
  FollowUpSheet: ({
    person,
    open,
  }: {
    person: FollowUp | null;
    open: boolean;
  }) =>
    open && person ? (
      <div data-testid="follow-up-sheet">
        <span>{person.name}</span>
        <span>{person.phone}</span>
        <span>{person.progress.reachedOut}</span>
        <span>{person.notes.join("|")}</span>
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
  notes: ["Sent welcome message"],
  outcome: "active",
};

describe("FollowUpReview", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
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
      root.render(<FollowUpReview requestId="req-42" onClose={onClose} />);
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
      root.render(<FollowUpReview requestId="req-missing" onClose={onClose} />);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchFollowUpByIdMock).toHaveBeenCalledWith(mockAdmin, "req-missing");
    expect(fetchContactPhoneMock).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="follow-up-sheet"]')).toBeNull();
  });
});
