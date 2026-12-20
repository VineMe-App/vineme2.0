import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type CapturedImageProps = {
  src: string;
  alt: string;
  sizes?: string;
  priority?: boolean;
  fill?: boolean;
  width?: number;
  height?: number;
  className?: string;
};

const capturedImages: CapturedImageProps[] = [];

vi.mock("next/image", () => ({
  default: (props: CapturedImageProps) => {
    capturedImages.push(props);
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={props.src}
        alt={props.alt}
        sizes={props.sizes}
        data-priority={props.priority ? "true" : "false"}
      />
    );
  },
}));

import PhoneMockupFan from "@/components/shared/PhoneMockupFan";
import CongregationHero from "@/components/congregation/Hero";
import ProductOverview from "@/components/church/ProductOverview";
import WelcomePoints from "@/components/church/WelcomePoints";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("PhoneMockupFan and public page image loading", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    capturedImages.length = 0;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("renders 3 phone mockups with explicit responsive sizes and no priority by default", () => {
    act(() => {
      root.render(<PhoneMockupFan />);
    });

    expect(capturedImages).toHaveLength(3);

    const bySrc = Object.fromEntries(
      capturedImages.map((img) => [img.src, img])
    );

    expect(bySrc["/images/app-screenshots/maps-iphone.png"]).toMatchObject({
      sizes: "(min-width: 1024px) 228px, (min-width: 768px) 209px, 210px",
      priority: false,
    });
    expect(
      bySrc["/images/app-screenshots/manage-groups-iphone.png"]
    ).toMatchObject({
      sizes: "(min-width: 1024px) 251px, (min-width: 768px) 228px, 230px",
      priority: false,
    });
    expect(
      bySrc["/images/app-screenshots/home-page-iphone.png"]
    ).toMatchObject({
      sizes: "(min-width: 1024px) 228px, 209px",
    });
    expect(
      bySrc["/images/app-screenshots/home-page-iphone.png"].priority
    ).toBeFalsy();
  });

  it("prioritizes only the two visible phones when prioritizeHero is true", () => {
    act(() => {
      root.render(<PhoneMockupFan prioritizeHero />);
    });

    const bySrc = Object.fromEntries(
      capturedImages.map((img) => [img.src, img])
    );

    expect(bySrc["/images/app-screenshots/maps-iphone.png"].priority).toBe(
      true
    );
    expect(
      bySrc["/images/app-screenshots/manage-groups-iphone.png"].priority
    ).toBe(true);
    expect(
      bySrc["/images/app-screenshots/home-page-iphone.png"].priority
    ).toBeFalsy();
  });

  it("uses SVG background logo and prioritizes only the two visible phones in congregation Hero", () => {
    act(() => {
      root.render(<CongregationHero />);
    });

    const phoneImages = capturedImages.filter((img) =>
      img.src.startsWith("/images/app-screenshots/")
    );
    expect(phoneImages).toHaveLength(3);
    for (const img of phoneImages) {
      expect(img.sizes).toBeTruthy();
    }

    const prioritizedPhones = phoneImages
      .filter((img) => img.priority)
      .map((img) => img.src);
    expect(prioritizedPhones.sort()).toEqual([
      "/images/app-screenshots/manage-groups-iphone.png",
      "/images/app-screenshots/maps-iphone.png",
    ]);

    expect(container.innerHTML).toContain(
      "/images/vineme-assets/LOGO/vineme_svg-02.svg"
    );
    expect(container.innerHTML).not.toContain("/images/vineme-logo-pink.png");
  });

  it("never sets priority on below-the-fold phone mockups in church ProductOverview", () => {
    act(() => {
      root.render(<ProductOverview />);
    });

    const phoneImages = capturedImages.filter((img) =>
      img.src.startsWith("/images/app-screenshots/")
    );
    expect(phoneImages).toHaveLength(3);
    for (const img of phoneImages) {
      expect(img.priority).toBeFalsy();
      expect(img.sizes).toBeTruthy();
    }
  });

  it("never sets priority and defines sizes='100vw' on welcome-points-bg.jpeg in WelcomePoints", () => {
    act(() => {
      root.render(<WelcomePoints />);
    });

    const bg = capturedImages.find(
      (img) => img.src === "/images/welcome-points-bg.jpeg"
    );
    expect(bg).toBeDefined();
    expect(bg?.priority).toBeFalsy();
    expect(bg?.sizes).toBe("100vw");
  });
});
