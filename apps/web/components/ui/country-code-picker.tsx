"use client";

import { Combobox } from "@base-ui/react/combobox";
import {
  COUNTRIES,
  type Country,
  searchCountries,
} from "@vineme/shared/src/countries";
import { CheckIcon, ChevronDownIcon, SearchIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";

type CountryGroup = { value: string; items: Country[] };

/** Popular countries first, then every other country A to Z. */
export function groupCountries(countries: Country[]): CountryGroup[] {
  return [
    { value: "Popular", items: countries.filter((c) => c.popular) },
    { value: "All countries", items: countries.filter((c) => !c.popular) },
  ].filter((group) => group.items.length > 0);
}

export const DEFAULT_COUNTRY: Country =
  COUNTRIES.find((country) => country.name === "United Kingdom") ?? COUNTRIES[0];

/**
 * The country code in front of a phone number (component audit, "Country
 * code picker"). Opens a popover with a search box: type to filter by country,
 * another name for it (e.g. "Scotland") or the code; arrows move; Enter picks.
 */
export function CountryCodePicker({
  value,
  onValueChange,
  disabled,
  className,
}: {
  value: Country;
  onValueChange: (country: Country) => void;
  disabled?: boolean;
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(
    () => groupCountries(searchCountries(query)),
    [query],
  );

  return (
    <Combobox.Root
      items={groupCountries(COUNTRIES)}
      filteredItems={filtered}
      value={value}
      onValueChange={(next) => {
        if (next) onValueChange(next as Country);
      }}
      inputValue={query}
      onInputValueChange={setQuery}
      onOpenChange={(open) => {
        if (!open) setQuery("");
      }}
      isItemEqualToValue={(a: Country, b: Country) => a.name === b.name}
      itemToStringLabel={(country: Country) => country.name}
      autoHighlight
      disabled={disabled}
    >
      <Combobox.Trigger
        aria-label={`Country code: ${value.name} ${value.dialCode}`}
        className={cn(
          "flex h-full shrink-0 cursor-pointer items-center gap-1.5 border-input border-e bg-muted ps-2.5 pe-2 text-foreground outline-none focus-visible:bg-accent data-disabled:cursor-not-allowed",
          className,
        )}
      >
        <span aria-hidden>{value.flag}</span>
        <span>{value.dialCode}</span>
        <ChevronDownIcon aria-hidden className="size-3.5 text-muted-foreground" />
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner align="start" sideOffset={4} className="z-50">
          <Combobox.Popup
            aria-label="Choose a country"
            className="flex max-h-[min(24rem,var(--available-height))] w-72 max-w-[var(--available-width)] origin-[var(--transform-origin)] flex-col rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg outline-none transition-[scale,opacity] duration-150 data-ending-style:scale-95 data-starting-style:scale-95 data-ending-style:opacity-0 data-starting-style:opacity-0"
          >
            <div className="mb-1 flex h-9 shrink-0 items-center gap-2 border-border border-b px-2 sm:pointer-fine:h-8">
              <SearchIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <Combobox.Input
                aria-label="Search country or code"
                placeholder="Search country or code"
                className="h-full min-w-0 grow bg-transparent text-base outline-none placeholder:text-muted-foreground/72 sm:pointer-fine:text-sm"
              />
            </div>
            <Combobox.Empty>
              <p className="px-2 py-3 text-muted-foreground text-sm">
                No country matches “{query.trim()}”.
              </p>
            </Combobox.Empty>
            <Combobox.List className="min-h-0 overflow-y-auto overscroll-contain scroll-py-1">
              {(group: CountryGroup) => (
                <Combobox.Group
                  key={group.value}
                  items={group.items}
                  className="border-border border-t pt-1 first:border-t-0 first:pt-0 [&+&]:mt-1"
                >
                  <Combobox.GroupLabel className="px-2 py-1 font-medium text-muted-foreground text-xs">
                    {group.value}
                  </Combobox.GroupLabel>
                  <Combobox.Collection>
                    {(country: Country) => (
                      <Combobox.Item
                        key={country.name}
                        value={country}
                        className="flex h-9 cursor-pointer select-none items-center gap-2 rounded-sm ps-2 pe-2 text-base outline-none data-highlighted:bg-accent sm:pointer-fine:h-8 sm:pointer-fine:text-sm"
                      >
                        <span aria-hidden>{country.flag}</span>
                        <span className="grow truncate">{country.name}</span>
                        <span className="text-muted-foreground">
                          {country.dialCode}
                        </span>
                        <span className="flex size-4 shrink-0 items-center justify-center">
                          <Combobox.ItemIndicator>
                            <CheckIcon aria-hidden className="size-4" />
                          </Combobox.ItemIndicator>
                        </span>
                      </Combobox.Item>
                    )}
                  </Combobox.Collection>
                </Combobox.Group>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
