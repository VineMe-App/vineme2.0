"use client";

import { OTPField } from "@base-ui/react/otp-field";
import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * A sign-in code in separate boxes (component audit, "OTP input"). Typing
 * moves to the next box; pasting or autofilling the whole code fills them all.
 */
export function OtpInput({
  length = 6,
  className,
  ...props
}: Omit<OTPField.Root.Props, "length"> & {
  length?: number;
}): React.ReactElement {
  return (
    <OTPField.Root
      length={length}
      className={cn("flex w-full gap-2", className)}
      data-slot="otp-input"
      {...props}
    >
      {Array.from({ length }, (_, index) => (
        <OTPField.Input
          key={index}
          aria-label={index === 0 ? undefined : `Digit ${index + 1} of ${length}`}
          className="h-12 min-w-0 flex-1 rounded-lg border border-input bg-background text-center font-semibold text-foreground text-vm-metric-md outline-none ring-ring/24 transition-shadow focus:border-ring focus:ring-[3px] aria-invalid:border-destructive/36 data-disabled:opacity-64 dark:bg-input/32"
        />
      ))}
    </OTPField.Root>
  );
}
