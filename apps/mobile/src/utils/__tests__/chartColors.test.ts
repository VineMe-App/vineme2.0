import { describe, expect, it } from '@jest/globals';

import {
  chartColors,
  getStageColor,
  primaryColors,
} from '../../theme/tokens/colors';

describe('getStageColor', () => {
  it('treats no status and 0 as not contacted', () => {
    expect(getStageColor(null)).toBe(chartColors.stage1);
    expect(getStageColor(undefined)).toBe(chartColors.stage1);
    expect(getStageColor(0)).toBe(chartColors.stage1);
  });

  it('gives each stage its own color', () => {
    expect([1, 2, 3].map(getStageColor)).toEqual([
      chartColors.stage2,
      chartColors.stage3,
      chartColors.stage4,
    ]);
  });

  it('keeps the primary pink out of the chart colors', () => {
    expect(
      Object.values(chartColors).map((color) => color.toLowerCase())
    ).not.toContain(primaryColors[500].toLowerCase());
  });
});
