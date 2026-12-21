"use client";

import { useEffect, useState, type ComponentProps } from "react";
import {
  circleFrame,
  circleLogo,
  subscribeCircle,
  turnFrame,
  turnLogo,
  subscribeTurn,
} from "@vineme/shared/src/circle-loader";
import { cn } from "@/lib/utils";

export function Spinner({
  className,
  page = false,
  ...props
}: ComponentProps<"svg"> & { page?: boolean }) {
  const [frame, setFrame] = useState(() =>
    page ? circleFrame(0) : turnFrame(0),
  );
  useEffect(() => {
    if (!window.matchMedia) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stop: (() => void) | undefined;
    function sync() {
      stop?.();
      if (motion.matches) {
        setFrame(page ? circleFrame(0) : turnFrame(0));
        stop = undefined;
      } else stop = page ? subscribeCircle(setFrame) : subscribeTurn(setFrame);
    }
    sync();
    motion.addEventListener("change", sync);
    return () => {
      stop?.();
      motion.removeEventListener("change", sync);
    };
  }, [page]);
  return (
    <svg
      viewBox={page ? "0 0 1000 1000" : "-10 -70 1000 1000"}
      fill="currentColor"
      aria-label="Loading"
      className={cn(
        "inline-block size-6 align-middle text-brand-pink",
        className,
      )}
      role="status"
      {...props}
    >
      <g transform={frame.transform}>
        <path d={page ? circleLogo : turnLogo} opacity={frame.logoOpacity} />
        {frame.bridges.map(
          (bridge, i) => bridge && <path key={i} {...bridge} />,
        )}
        {frame.points.map((point, i) => (
          <circle key={i} {...point} />
        ))}
      </g>
    </svg>
  );
}
