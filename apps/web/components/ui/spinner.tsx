"use client";

import { useEffect, useState, type ComponentProps } from "react";
import {
  circleFrame,
  circleLogo,
  subscribeCircle,
} from "@vineme/shared/src/circle-loader";
import { cn } from "@/lib/utils";

export function Spinner({ className, ...props }: ComponentProps<"svg">) {
  const [frame, setFrame] = useState(() => circleFrame(0));
  useEffect(() => {
    if (!window.matchMedia) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stop: (() => void) | undefined;
    function sync() {
      stop?.();
      if (motion.matches) {
        setFrame(circleFrame(0));
        stop = undefined;
      } else stop = subscribeCircle(setFrame);
    }
    sync();
    motion.addEventListener("change", sync);
    return () => {
      stop?.();
      motion.removeEventListener("change", sync);
    };
  }, []);
  return (
    <svg
      viewBox="0 0 1000 1000"
      fill="currentColor"
      aria-label="Loading"
      className={cn(
        "inline-block size-6 align-middle text-brand-pink",
        className,
      )}
      role="status"
      {...props}
    >
      <path d={circleLogo} opacity={frame.logoOpacity} />
      {frame.bridges.map((bridge, i) => bridge && <path key={i} {...bridge} />)}
      {frame.points.map((point, i) => (
        <circle key={i} {...point} r={frame.radius} />
      ))}
    </svg>
  );
}
