"use client";

import type { ReactNode } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * An outlined icon button for cards and table rows, where a pink button on
 * every row would be too much. The icon is never the only label: `tooltip` is
 * the short name on hover and focus, `label` is the full one for screen
 * readers. Cards use the 40px size, table rows the 32px `row` size.
 */
export function IconAction({
  tooltip,
  label,
  size = "card",
  children,
  ...props
}: Omit<ButtonProps, "size" | "variant" | "aria-label"> & {
  tooltip: string;
  label: string;
  size?: "card" | "row";
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="outline"
            size={size === "card" ? "icon-xl" : "icon"}
            aria-label={label}
            {...props}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipPopup>{tooltip}</TooltipPopup>
    </Tooltip>
  );
}
