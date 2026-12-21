import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import {
  circleFrame,
  subscribeCircle,
  turnFrame,
} from "@vineme/shared/src/circle-loader";
import { Spinner } from "../spinner";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Circle loader", () => {
  it("orbits with six separate dots and returns to the logo at 1×", () => {
    const orbit = circleFrame(1600);
    expect(orbit.points).toHaveLength(6);
    expect(orbit.logoOpacity).toBe(0);
    expect(orbit.bridges.every((link) => link === null)).toBe(true);
    expect(circleFrame(3200)).toEqual(circleFrame(0));
  });

  it("turns the mini mark 120 degrees per step and loops after three", () => {
    expect(turnFrame(442.4).points[0].r).toBeCloseTo(174 * 1.13);
    expect(turnFrame(1120).transform).toContain("rotate(120)");
    expect(turnFrame(2240).transform).toContain("rotate(240)");
    expect(turnFrame(3360)).toEqual(turnFrame(0));
  });

  it("gradually reconnects the dots in sequence", () => {
    const [first, second, third] = circleFrame(2496).bridges;
    expect(first?.opacity).toBeLessThan(1);
    expect(first!.opacity).toBeGreaterThan(second!.opacity);
    expect(second!.opacity).toBeGreaterThan(third!.opacity);
    expect(third!.opacity).toBeGreaterThan(0);
  });

  it("shares a single frame between subscribers and stops after unmount", () => {
    const request = vi.fn((_callback: FrameRequestCallback) => 1);
    const cancel = vi.fn();
    vi.stubGlobal("requestAnimationFrame", request);
    vi.stubGlobal("cancelAnimationFrame", cancel);
    const left = vi.fn();
    const right = vi.fn();
    const stopLeft = subscribeCircle(left);
    const stopRight = subscribeCircle(right);
    expect(request).toHaveBeenCalledTimes(1);
    request.mock.calls[0][0](100);
    expect(left.mock.calls[0][0]).toBe(right.mock.calls[0][0]);
    stopLeft();
    expect(cancel).not.toHaveBeenCalled();
    stopRight();
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("keeps a labelled, stationary logo for reduced motion", () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const request = vi.fn();
    vi.stubGlobal("requestAnimationFrame", request);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const host = document.createElement("div");
    const root = createRoot(host);
    act(() => root.render(<Spinner aria-label="Loading groups" />));
    const logo = host.querySelector(
      '[role="status"][aria-label="Loading groups"]',
    )!;
    expect(logo.querySelectorAll("circle")).toHaveLength(3);
    expect(logo.querySelector("path")?.getAttribute("opacity")).toBe("1");
    expect(request).not.toHaveBeenCalled();
    act(() => root.unmount());
  });
});
