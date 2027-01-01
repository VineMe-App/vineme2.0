"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * On/off control (component audit, "Switch"): on is a brand pink track with a
 * white thumb; off is the muted fill with the input border so it shows on
 * white. Larger on touch screens. Label it with `Label` or `FieldLabel`.
 */
export function Switch({
  className,
  ...props
}: SwitchPrimitive.Root.Props): React.ReactElement {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "group/switch relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full border p-px outline-none transition-colors sm:pointer-fine:h-5 sm:pointer-fine:w-8.5",
        "border-input bg-muted data-checked:border-primary data-checked:bg-primary",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
        "data-disabled:cursor-not-allowed data-disabled:opacity-64",
        className,
      )}
      data-slot="switch"
      {...props}
    >
      <SwitchPrimitive.Thumb
        className="pointer-events-none block size-5 rounded-full bg-white shadow-sm transition-transform dark:data-unchecked:bg-input data-checked:translate-x-4 sm:pointer-fine:size-4 sm:pointer-fine:data-checked:translate-x-3.5"
        data-slot="switch-thumb"
      />
    </SwitchPrimitive.Root>
  );
}

export { SwitchPrimitive };
