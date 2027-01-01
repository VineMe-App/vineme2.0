"use client";

import { SearchIcon, XIcon } from "lucide-react";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import { Input, type InputProps } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * The one search field for the website and dashboard (component audit,
 * "Search"): a pill with a search icon, and a clear button once there is text.
 */
export function SearchInput({
  value,
  onValueChange,
  className,
  clearLabel = "Clear search",
  size = "lg",
  ...props
}: Omit<InputProps, "value" | "onChange" | "type"> & {
  value: string;
  onValueChange: (value: string) => void;
  clearLabel?: string;
}): React.ReactElement {
  return (
    <div className={cn("relative min-w-0", className)} data-slot="search-input">
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        size={size}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        className="rounded-full before:rounded-full [&_input]:ps-9 [&_input]:pe-10"
        {...props}
      />
      {value ? (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={clearLabel}
          onClick={() => onValueChange("")}
          className="absolute top-1/2 right-2 -translate-y-1/2"
        >
          <XIcon aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}
