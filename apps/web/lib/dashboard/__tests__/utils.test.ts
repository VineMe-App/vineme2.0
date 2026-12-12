import { describe, expect, it } from 'vitest';
import { getInitials, ledByLabel } from '@/lib/dashboard/utils';

describe('getInitials', () => {
  it('takes the first letter of the first two words', () => {
    expect(getInitials('Sam Jones')).toBe('SJ');
    expect(getInitials('alex de souza')).toBe('AD');
  });

  it('copes with a single name', () => {
    expect(getInitials('Sam')).toBe('S');
  });
});

describe('ledByLabel', () => {
  it('says when a group has no leader', () => {
    expect(ledByLabel([])).toBe('No leader yet');
  });

  it('names one or two leaders and counts the rest', () => {
    expect(ledByLabel(['Sam'])).toBe('Led by Sam');
    expect(ledByLabel(['Sam', 'Alex'])).toBe('Led by Sam and Alex');
    expect(ledByLabel(['Sam', 'Alex', 'Jo', 'Kim'])).toBe(
      'Led by Sam and Alex +2'
    );
  });
});
