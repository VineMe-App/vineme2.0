export type ColourGroup = { name: string; swatches: [string, string][] };

/** Flattens theme.colors into groups of [name, value] swatches. */
export function colourGroups(colors: object): ColourGroup[] {
  const loose: [string, string][] = [];
  const groups: ColourGroup[] = [];
  for (const [name, value] of Object.entries(colors)) {
    if (typeof value === 'string') {
      loose.push([name, value]);
    } else if (value && typeof value === 'object') {
      const swatches = Object.entries(value).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string'
      );
      if (swatches.length) groups.push({ name, swatches });
    }
  }
  if (loose.length) groups.unshift({ name: 'Other', swatches: loose });
  return groups;
}
