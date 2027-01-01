import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FollowUp } from "@/lib/dashboard/types";

const rpc = vi.hoisted(() => vi.fn());
const admin = vi.hoisted(() => ({ userId: "admin-1", supabase: { rpc } }));

vi.mock("@/lib/dashboard/admin-context", () => ({ useAdmin: () => admin }));
vi.mock("@/lib/dashboard/queries", () => ({
  fetchContactPhone: () => Promise.resolve(""),
}));

import { FollowUpSheet } from "@/components/dashboard/FollowUpSheet";

const mia: FollowUp = {
  id: "req-1",
  userId: "user-1",
  name: "Mia Member",
  group: "Alpha",
  groupId: "group-1",
  leader: "Lena Leader & Otto Other",
  leaders: [
    { id: "lead-1", name: "Lena Leader" },
    { id: "lead-2", name: "Otto Other" },
  ],
  stage: 1,
  requestedOn: "1 Apr",
  requestedAt: "2026-04-01T10:00:00.000Z",
  requestedDaysAgo: 19,
  followUp: "on_track",
  phone: "",
  phoneLookedUp: true,
  progress: { reachedOut: "2 Apr", invited: null, attended: null },
  history: [],
};
const attended: FollowUp = {
  ...mia,
  stage: 3,
  progress: { reachedOut: "2 Apr", invited: "3 Apr", attended: "4 Apr" },
};

describe("FollowUpSheet", () => {
  let root: Root;
  const onRefresh = vi.fn(() => Promise.resolve());
  const onResolved = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    // jsdom has no PointerEvent, which Base UI's checkbox clicks with.
    vi.stubGlobal("PointerEvent", MouseEvent);
    vi.clearAllMocks();
    rpc.mockResolvedValue({ error: null });
    root = createRoot(document.body.appendChild(document.createElement("div")));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
  });

  const show = (person: FollowUp) =>
    act(async () =>
      root.render(
        <FollowUpSheet
          person={person}
          open
          onOpenChange={() => {}}
          onRefresh={onRefresh}
          onResolved={onResolved}
        />,
      ),
    );
  const dialog = () =>
    document.querySelector<HTMLElement>('[data-slot="dialog-popup"]');
  const button = (name: string, within: ParentNode = document) =>
    [...within.querySelectorAll("button")].find(
      (element) => element.textContent?.trim() === name,
    );
  const click = (element: Element | null | undefined) =>
    act(async () => {
      expect(element).toBeTruthy();
      (element as HTMLElement).click();
    });
  const tick = (label: string) =>
    click(
      [...document.querySelectorAll("label")]
        .find((element) => element.textContent?.includes(label))
        ?.querySelector('[role="checkbox"]'),
    );
  const type = (selector: string, text: string) =>
    act(async () => {
      const field = document.querySelector(selector) as HTMLInputElement;
      Object.getOwnPropertyDescriptor(
        Object.getPrototypeOf(field),
        "value",
      )?.set?.call(field, text);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });

  it("saves a stage only once it's confirmed on the leaders' behalf", async () => {
    await show(mia);
    await tick("Spoken to");
    expect(dialog()?.textContent).toContain("Move Mia Member to Spoken to?");
    expect(dialog()?.textContent).toContain(
      "on behalf of Lena Leader and Otto Other",
    );
    expect(rpc).not.toHaveBeenCalled();

    await type('[name="confirm-note"]', " Rang them ");
    await click(button("Move to Spoken to", dialog()!));
    expect(rpc.mock.calls).toEqual([
      [
        "set_join_request_stage",
        {
          p_request_id: "req-1",
          p_note: "Rang them",
          p_from_stage: 1,
          p_to_stage: 2,
        },
      ],
    ]);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(onResolved).not.toHaveBeenCalled();
  });

  it("saves nothing when cancelled", async () => {
    await show(mia);
    await tick("Spoken to");
    await click(button("Cancel", dialog()!));
    expect(rpc).not.toHaveBeenCalled();
  });

  it("unticking goes back to the stage before", async () => {
    await show(attended);
    await tick("Spoken to");
    await click(button("Move back", dialog()!));
    expect(rpc.mock.calls[0][1]).toMatchObject({
      p_from_stage: 3,
      p_to_stage: 1,
    });
  });

  it("adds and archives after saying what the person will be told", async () => {
    await show(attended);
    await click(button("Add to group"));
    expect(dialog()?.textContent).toContain("you approved their request");
    await click(button("Add to group", dialog()!));
    expect(rpc).toHaveBeenLastCalledWith("add_join_request_to_group", {
      p_request_id: "req-1",
      p_note: null,
    });
    expect(onResolved).toHaveBeenCalledTimes(1);

    await show({ ...attended, id: "req-2" });
    await click(button("Archive"));
    expect(dialog()?.textContent).toContain("you declined their request");
    await click(button("Archive", dialog()!));
    expect(rpc).toHaveBeenLastCalledWith("archive_join_request", {
      p_request_id: "req-2",
      p_note: null,
      p_reason: "No longer interested",
    });
    expect(onResolved).toHaveBeenCalledTimes(2);
  });

  it("says so when the admin leads the group, or nobody does", async () => {
    await show({ ...mia, leaders: [{ id: "admin-1", name: "Sam Admin" }] });
    await tick("Spoken to");
    expect(dialog()?.textContent).toContain("as a leader of Alpha");

    await show({ ...mia, id: "req-2", leaders: [] });
    await tick("Spoken to");
    expect(dialog()?.textContent).toContain("has no leader yet");
  });

  it("keeps the pop-up open with the reason when saving fails", async () => {
    await show(mia);
    await tick("Spoken to");
    rpc.mockResolvedValueOnce({ error: { code: "PGRST202" } });
    await click(button("Move to Spoken to", dialog()!));
    expect(dialog()?.textContent).toContain("Saving isn’t available here yet");
    expect(onRefresh).not.toHaveBeenCalled();

    rpc.mockResolvedValueOnce({ error: { code: "PT409" } });
    await click(button("Move to Spoken to", dialog()!));
    expect(dialog()?.textContent).toContain("This request has just changed");
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(button("Move to Spoken to", dialog()!)).toBeUndefined();
  });

  it("saves a clergy note, with the tick only when it's ticked", async () => {
    await show(mia);
    expect(document.body.textContent).toContain(
      "This group’s leaders can see your note",
    );
    expect(button("Add")?.disabled).toBe(true);

    await type('[name="note"]', "Left a voicemail");
    await click(button("Add"));
    expect(rpc).toHaveBeenLastCalledWith("add_clergy_note", {
      p_request_id: "req-1",
      p_note: "Left a voicemail",
      p_spoken_to: false,
    });

    await tick("I’ve spoken to Mia");
    expect(document.body.textContent).toContain(
      "This restarts the follow-up clock",
    );
    await click(button("Add"));
    expect(rpc).toHaveBeenLastCalledWith("add_clergy_note", {
      p_request_id: "req-1",
      p_note: "",
      p_spoken_to: true,
    });
    expect(onRefresh).toHaveBeenCalledTimes(2);
  });

  it("keeps the note when it doesn't save", async () => {
    await show(mia);
    await type('[name="note"]', "Left a voicemail");
    rpc.mockResolvedValueOnce({ error: { code: "500" } });
    await click(button("Add"));
    expect(document.body.textContent).toContain("We could not save that");
    expect(
      document.querySelector<HTMLInputElement>('[name="note"]')?.value,
    ).toBe("Left a voicemail");
  });
});
