/**
 * A phone number written for people: UK mobiles as +44 7700 900123, London
 * numbers as +44 20 7946 0000. Anything else gets a leading + and is left as is.
 */
export function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return raw;
  if (digits.startsWith("44") && digits.length === 12) {
    const national = digits.slice(2);
    if (national.startsWith("20")) {
      return `+44 ${national.slice(0, 2)} ${national.slice(2, 6)} ${national.slice(6)}`;
    }
    return `+44 ${national.slice(0, 4)} ${national.slice(4)}`;
  }
  return `+${digits}`;
}

/** The digits for tel: and wa.me links. */
export function phoneDigits(raw: string): string {
  return raw.replace(/\D/g, "");
}
