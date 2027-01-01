import { act, type AnchorHTMLAttributes, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface RecordedLinkCall {
  href: string;
  prefetch: boolean | "auto" | null | undefined;
}

const recordedLinkCalls: RecordedLinkCall[] = [];

vi.mock("next/link", () => ({
  default: ({
    href,
    prefetch,
    children,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    prefetch?: boolean | "auto" | null;
    children?: ReactNode;
  }) => {
    recordedLinkCalls.push({ href, prefetch });
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt: string; src: string }) => (
    <span data-alt={alt} data-src={src} />
  ),
}));

import Footer from "@/components/shared/Footer";
import Navbar from "@/components/shared/Navbar";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("Shared navigation prefetch configuration", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    recordedLinkCalls.length = 0;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("sets prefetch={false} on every Navbar desktop and mobile Link", () => {
    act(() => {
      root.render(<Navbar />);
    });

    expect(recordedLinkCalls).toHaveLength(6);
    expect(recordedLinkCalls.map((call) => call.href)).toEqual([
      "/church",
      "/find",
      "/login",
      "/church",
      "/find",
      "/login",
    ]);

    for (const call of recordedLinkCalls) {
      expect(call.prefetch).toBe(false);
    }
  });

  it("sets prefetch={false} on every Footer desktop and mobile Link", () => {
    act(() => {
      root.render(<Footer />);
    });

    expect(recordedLinkCalls).toHaveLength(6);
    expect(recordedLinkCalls.map((call) => call.href)).toEqual([
      "/legal/end-user-terms",
      "/legal/church-terms",
      "/legal/privacy-policy",
      "/legal/end-user-terms",
      "/legal/church-terms",
      "/legal/privacy-policy",
    ]);

    for (const call of recordedLinkCalls) {
      expect(call.prefetch).toBe(false);
    }
  });
});
