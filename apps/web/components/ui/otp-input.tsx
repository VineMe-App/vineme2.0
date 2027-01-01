"use client";

import { OTPField } from "@base-ui/react/otp-field";
import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * A sign-in code in separate boxes (component audit, "OTP input", as the
 * mobile app's desired design): six 44px square boxes, 8px apart, digits in
 * Allo 24/30. Typing moves to the next box; pasting or autofilling the whole
 * code fills them all. `invalid` turns the borders red for a wrong code, and
 * `disabled` fades the boxes while the code is being checked.
 */
export function OtpInput({
  length = 6,
  invalid = false,
  className,
  ...props
}: Omit<OTPField.Root.Props, "length"> & {
  length?: number;
  invalid?: boolean;
}): React.ReactElement {
  return (
    <OTPField.Root
      length={length}
      className={cn("flex gap-2 data-disabled:opacity-64", className)}
      data-slot="otp-input"
      {...props}
    >
      {Array.from({ length }, (_, index) => (
        <OTPField.Input
          key={index}
          aria-label={index === 0 ? undefined : `Digit ${index + 1} of ${length}`}
          aria-invalid={invalid || undefined}
          // A text input is about 20 characters wide by default, which would
          // set the card's minimum width and push it off screen.
          size={1}
          // Boxes may shrink a little where six don't fit, such as a 390px
          // phone inside a padded card.
          className="h-11 w-11 min-w-0 shrink rounded-lg border border-input bg-background text-center font-extrabold text-foreground text-vm-section tracking-[-0.015em] outline-none transition-shadow focus:border-primary focus:ring-[3px] focus:ring-primary/24 aria-invalid:border-destructive/36 aria-invalid:focus:ring-destructive/16 dark:bg-input/32"
        />
      ))}
    </OTPField.Root>
  );
}
