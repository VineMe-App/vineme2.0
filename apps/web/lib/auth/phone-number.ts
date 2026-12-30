/**
 * Joins a country's dialling code and the number someone typed into one
 * international number for Supabase, e.g. "+44" and "07700 900123" give
 * "+447700900123".
 *
 * - Spaces, brackets, dashes and dots are dropped.
 * - One leading 0 (the trunk prefix, as in UK numbers) is dropped, except for
 *   Italy (+39), where the 0 is part of the number.
 * - A number typed with its own "+" or "00" prefix is used as it is.
 *
 * Returns "" when there are no digits.
 */
export function toInternationalNumber(dialCode: string, typed: string): string {
  const compact = typed.replace(/[\s().-]/g, "");
  if (compact.startsWith("+")) return `+${compact.slice(1).replace(/\D/g, "")}`;
  if (compact.startsWith("00")) return `+${compact.slice(2).replace(/\D/g, "")}`;

  let digits = compact.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0") && dialCode !== "+39") digits = digits.slice(1);
  return `${dialCode}${digits}`;
}
