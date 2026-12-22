// Reads the app's source file, so run in node rather than jsdom.
// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ARCHIVE_REASONS } from "@/lib/dashboard/archive-reasons";

const appModal = fileURLToPath(
  new URL(
    "../../../../mobile/src/components/groups/ArchiveRequestModal.tsx",
    import.meta.url,
  ),
);

describe("ARCHIVE_REASONS", () => {
  it("matches the list the app saves", () => {
    const source = readFileSync(appModal, "utf8");
    const block = source.match(/const ARCHIVE_REASONS = \[([\s\S]*?)\]/);
    expect(block, "ARCHIVE_REASONS not found in the app's archive modal").not.toBeNull();
    const appReasons = [...(block?.[1] ?? "").matchAll(/['"]([^'"]+)['"]/g)].map(
      (match) => match[1],
    );
    expect([...ARCHIVE_REASONS]).toEqual(appReasons);
  });
});
