import { describe, expect, it } from 'vitest';
import { getInitials, ledByLabel, waitingChangeLabel } from '@/lib/dashboard/utils';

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

  it('names every leader', () => {
    expect(ledByLabel(['Sam'])).toBe('Led by Sam');
    expect(ledByLabel(['Sam', 'Alex'])).toBe('Led by Sam and Alex');
    expect(ledByLabel(['Sam', 'Alex', 'Jo', 'Kim'])).toBe(
      'Led by Sam, Alex, Jo and Kim'
    );
  });
});

describe('waitingChangeLabel', () => {
  it('compares new requests with resolved ones', () => {
    expect(waitingChangeLabel(3, 5)).toBe('2 fewer waiting than on Monday');
    expect(waitingChangeLabel(4, 1)).toBe('3 more waiting than on Monday');
    expect(waitingChangeLabel(2, 2)).toBe('Same number waiting as on Monday');
  });
});
