import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Member, MemberDetail } from "@/lib/dashboard/types";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const mockAdmin = {
  supabase: {},
  churchId: "church-1",
  serviceId: "service-1",
};

const fetchContactPhoneMock = vi.fn();
const fetchMemberMock = vi.fn();
const fetchMemberDetailMock = vi.fn();

vi.mock("@/lib/dashboard/admin-context", () => ({
  useAdmin: () => mockAdmin,
}));

vi.mock("@/lib/dashboard/queries", () => ({
  fetchContactPhone: (...args: unknown[]) => fetchContactPhoneMock(...args),
  fetchMember: (...args: unknown[]) => fetchMemberMock(...args),
  fetchMemberDetail: (...args: unknown[]) => fetchMemberDetailMock(...args),
}));

vi.mock("@/components/dashboard/FollowUpReview", () => ({
  FollowUpReview: () => null,
}));

vi.mock("@/components/ui/sheet", () => ({
  Sheet: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? <div data-testid="sheet">{children}</div> : null,
  SheetPopup: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SheetHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SheetTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
  SheetDescription: ({ children }: { children: ReactNode }) => <p>{children}</p>,
  SheetPanel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

import { MemberSheet, MemberSheetById } from "@/components/dashboard/MemberSheet";

const sampleMember: Member = {
  id: "user-123",
  name: "Hannah Lee",
  avatarUrl: null,
  role: "Congregation",
  status: "Connected",
  group: "North Alpha",
  joined: "Jan 2026",
  joinedOn: "15 January 2026",
  joinedAt: "2026-01-15T10:00:00Z",
  isNew: true,
  isNewcomer: true,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("MemberSheet", () => {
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

  it("lazy-loads phone and member details on open and renders loading then ready states", async () => {
    const phoneDeferred = deferred<string>();
    const detailDeferred = deferred<MemberDetail>();
    fetchContactPhoneMock.mockReturnValue(phoneDeferred.promise);
    fetchMemberDetailMock.mockReturnValue(detailDeferred.promise);

    act(() => {
      root.render(
        <MemberSheet member={sampleMember} open onOpenChange={() => {}} />,
      );
    });

    expect(fetchContactPhoneMock).toHaveBeenCalledTimes(1);
    expect(fetchContactPhoneMock).toHaveBeenCalledWith(mockAdmin, "user-123");
    expect(fetchMemberDetailMock).toHaveBeenCalledTimes(1);
    expect(fetchMemberDetailMock).toHaveBeenCalledWith(mockAdmin, "user-123");

    expect(container.textContent).toContain("Looking up their number...");
    expect(container.textContent).toContain("Loading their bio...");
    expect(container.textContent).toContain("Loading their groups...");

    await act(async () => {
      phoneDeferred.resolve("07700 900123");
      detailDeferred.resolve({
        bio: "Enjoys hiking and small groups.",
        memberships: [
          {
            id: "gm-1",
            group: "North Alpha",
            groupClosed: false,
            role: "leader",
            status: "active",
            stage: 3,
          },
        ],
      });
    });

    expect(container.textContent).toContain("07700 900123");
    expect(container.textContent).toContain("Enjoys hiking and small groups.");
    expect(container.textContent).toContain("North Alpha");
    expect(container.textContent).toContain("Leader");
  });

  it("renders empty states when bio is blank and memberships are empty", async () => {
    fetchContactPhoneMock.mockResolvedValue("");
    fetchMemberDetailMock.mockResolvedValue({ bio: "", memberships: [] });

    await act(async () => {
      root.render(
        <MemberSheet member={sampleMember} open onOpenChange={() => {}} />,
      );
    });

    expect(container.textContent).toContain("No phone number on file.");
    expect(container.textContent).toContain("They have not added a bio yet.");
    expect(container.textContent).toContain("Hasn't asked to join a group yet.");
  });

  it("renders error states in About and Groups without blocking Contact", async () => {
    fetchContactPhoneMock.mockResolvedValue("07700 900999");
    fetchMemberDetailMock.mockRejectedValue(new Error("db error"));

    await act(async () => {
      root.render(
        <MemberSheet member={sampleMember} open onOpenChange={() => {}} />,
      );
    });

    expect(container.textContent).toContain("07700 900999");
    expect(container.textContent).toContain("We could not load their bio.");
    expect(container.textContent).toContain("We could not load their groups.");
  });

  it("MemberSheetById loads summary and details once without duplicate requests", async () => {
    fetchMemberMock.mockResolvedValue(sampleMember);
    fetchContactPhoneMock.mockResolvedValue("07700 900123");
    fetchMemberDetailMock.mockResolvedValue({
      bio: "Loaded once.",
      memberships: [],
    });

    await act(async () => {
      root.render(<MemberSheetById userId="user-123" onClose={() => {}} />);
    });

    expect(fetchMemberMock).toHaveBeenCalledTimes(1);
    expect(fetchMemberMock).toHaveBeenCalledWith(mockAdmin, "user-123");
    expect(fetchContactPhoneMock).toHaveBeenCalledTimes(1);
    expect(fetchMemberDetailMock).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("Loaded once.");
  });
});
