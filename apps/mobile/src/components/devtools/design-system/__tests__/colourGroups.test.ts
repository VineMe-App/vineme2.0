import { describe, expect, it } from '@jest/globals';
import { colourGroups } from '../colourGroups';

describe('colourGroups', () => {
  it('groups nested colour tokens and collects loose ones', () => {
    const groups = colourGroups({
      accent: '#000000',
      primary: { 50: '#ffffff', 500: '#ff0083' },
      text: { primary: '#2c2235', nested: { skip: true } },
      empty: { nested: { skip: true } },
    });
    expect(groups).toEqual([
      { name: 'Other', swatches: [['accent', '#000000']] },
      {
        name: 'primary',
        swatches: [
          ['50', '#ffffff'],
          ['500', '#ff0083'],
        ],
      },
      { name: 'text', swatches: [['primary', '#2c2235']] },
    ]);
  });

  it('returns no groups for an empty theme', () => {
    expect(colourGroups({})).toEqual([]);
  });
});
