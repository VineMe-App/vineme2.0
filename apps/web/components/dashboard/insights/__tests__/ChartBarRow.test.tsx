import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ChartBarList,
  ChartBarRow,
  shortPeriodLabel,
  type BarSegment,
} from '@/components/dashboard/insights/charts';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const segments: BarSegment[] = [
  { key: 'a', label: 'Not contacted', value: 3, color: 'var(--chart-stage-1)' },
  { key: 'b', label: 'Reached out', value: 0, color: 'var(--chart-stage-2)' },
  { key: 'c', label: 'Spoken to', value: 1, color: 'var(--chart-stage-3)' },
];

describe('ChartBarRow', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function render(node: React.ReactNode) {
    act(() => {
      root.render(<ChartBarList label="Test chart">{node}</ChartBarList>);
    });
  }

  it('puts the name, value and count on one line over a full-width bar', () => {
    render(
      <ChartBarRow
        label="Prayer (Morning)"
        value="90%"
        count="9 of 10"
        max={100}
        track
        segments={[{ key: 'r', label: 'Reached out', value: 90, color: 'red' }]}
      />
    );
    const row = container.querySelector('li')!;
    const [line, bar] = row.firstElementChild!.children;
    expect(line.textContent).toBe('Prayer (Morning)90%9 of 10');
    expect(line.querySelector('[title="Prayer (Morning)"]')).not.toBeNull();
    // The bar is its own line, the full width of the row, under the text.
    expect(bar.className).toContain('w-full');
    expect(bar.getAttribute('aria-hidden')).toBe('true');
    expect((bar.firstElementChild as HTMLElement).style.width).toBe('90%');
  });

  it('sizes a stacked bar by its total and leaves out empty series', () => {
    render(
      <ChartBarRow label="Alpha" value={4} max={8} segments={segments} />
    );
    const fill = container.querySelector('li [aria-hidden] > span') as HTMLElement;
    expect(fill.style.width).toBe('50%');
    expect(fill.className).toContain('gap-0.5');
    const shown = [...fill.querySelectorAll('[data-segment]')].map((el) =>
      el.getAttribute('data-segment')
    );
    expect(shown).toEqual(['a', 'c']);
    // Without details there is nothing to tap.
    expect(container.querySelector('button')).toBeNull();
  });

  it('opens its numbers in place when tapped', () => {
    let open = false;
    const draw = () =>
      render(
        <ChartBarRow
          label="Alpha"
          value={4}
          max={4}
          segments={segments}
          details={segments.map(({ label, value, color }) => ({ label, value, color }))}
          open={open}
          onOpenChange={(next) => {
            open = next;
            draw();
          }}
        />
      );
    draw();
    const button = container.querySelector('button')!;
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelectorAll('li li')).toHaveLength(0);

    act(() => button.click());
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(button.getAttribute('aria-controls')!);
    expect(panel?.parentElement).toBe(button.parentElement);
    expect([...panel!.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'Not contacted3',
      'Reached out0',
      'Spoken to1',
    ]);

    act(() => button.click());
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('says why a small group needs care in words', () => {
    render(
      <ChartBarRow
        label="Young Adults"
        value="33%"
        max={100}
        segments={[{ key: 'r', label: 'Reached out', value: 33, color: 'red' }]}
        note="Fewer than 5 requests, so read with care"
      />
    );
    expect(container.textContent).toContain('Fewer than 5 requests, so read with care');
    expect(container.querySelector('li')?.className).not.toContain('opacity');
  });
});

describe('shortPeriodLabel', () => {
  it('shortens months to their names and leaves weeks and quarters', () => {
    expect(shortPeriodLabel('Sep 2026', 'month')).toBe('Sep');
    expect(shortPeriodLabel('1 Oct', 'week')).toBe('1 Oct');
    expect(shortPeriodLabel('Q3 2026', 'quarter')).toBe('Q3 2026');
  });
});
