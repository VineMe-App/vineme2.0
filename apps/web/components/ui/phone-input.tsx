"use client";

import type { Country } from "@vineme/shared/src/countries";
import type * as React from "react";
import { CountryCodePicker } from "@/components/ui/country-code-picker";
import { cn } from "@/lib/utils";

/**
 * A phone number with its country code inside the same field (component audit,
 * "Country code picker", web proposal). Join the two with
 * `toInternationalNumber` from `lib/auth/phone-number`.
 */
export function PhoneInput({
  country,
  onCountryChange,
  value,
  onValueChange,
  className,
  disabled,
  ...props
}: Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> & {
  country: Country;
  onCountryChange: (country: Country) => void;
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <span
      className={cn(
        "relative flex h-9 w-full items-center overflow-hidden rounded-lg border border-input bg-background text-base shadow-xs/5 ring-ring/24 transition-shadow has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-[3px] has-disabled:opacity-64 has-aria-invalid:border-destructive/36 sm:pointer-fine:h-8 sm:pointer-fine:text-sm dark:bg-input/32",
        className,
      )}
      data-slot="phone-input"
    >
      <CountryCodePicker
        value={country}
        onValueChange={onCountryChange}
        disabled={disabled}
      />
      <input
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        disabled={disabled}
        className="h-full min-w-0 grow bg-transparent px-2.5 text-foreground outline-none placeholder:text-muted-foreground/72"
        {...props}
      />
    </span>
  );
}
