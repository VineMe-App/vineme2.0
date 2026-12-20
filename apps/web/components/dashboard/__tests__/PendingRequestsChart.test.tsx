import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildRows,
  PendingRequestsChart,
} from '@/components/dashboard/PendingRequestsChart';
import type {
  FollowUp,
  FollowUpState,
  PendingRequestChartItem,
} from '@/lib/dashboard/types';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let id = 0;
function request(
  group: string,
  followUp: FollowUpState,
  progress: Partial<FollowUp['progress']> = {}
): FollowUp {
  id += 1;
  return {
    id: `r${id}`,
    group,
    groupId: group,
    followUp,
    progress: { reachedOut: null, invited: null, attended: null, ...progress },
  } as FollowUp;
}

// Alpha has the most requests; Beta has the most needing attention.
const people: FollowUp[] = [
  request('Alpha', 'on_track', { reachedOut: 'Mon' }),
  request('Alpha', 'on_track', { reachedOut: 'Mon' }),
  request('Alpha', 'needs_first_contact'),
  request('Alpha', 'needs_attention'),
  request('Beta', 'needs_attention'),
  request('Beta', 'needs_attention', { reachedOut: 'Tue' }),
  request('Gamma', 'needs_first_contact'),
];

describe('buildRows', () => {
  it('sorts by total in the stage view', () => {
    const rows = buildRows(people, 'stage');
    expect(rows.map((row) => row.name)).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(rows[0].counts).toEqual({
      'not-reached': 2,
      'reached-out': 2,
      invited: 0,
      attended: 0,
    });
  });

  it('puts the groups with the most needing attention first in the follow-up view', () => {
    const rows = buildRows(people, 'follow-up');
    expect(rows.map((row) => row.name)).toEqual(['Beta', 'Alpha', 'Gamma']);
    expect(rows[1].counts).toEqual({
      needs_attention: 1,
      on_track: 2,
      needs_first_contact: 1,
    });
    expect(rows[1].total).toBe(4);
  });
});

describe('PendingRequestsChart', () => {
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

  const groupOrder = () =>
    [...container.querySelectorAll('[role=group] p[title]')].map((el) =>
      el.getAttribute('title')
    );

  it('switches to follow-up states and re-sorts the groups', () => {
    act(() => {
      root.render(<PendingRequestsChart people={people} hasError={false} />);
    });
    expect(groupOrder()).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(container.textContent).toContain('Not contacted');

    const tab = [...container.querySelectorAll('[role=tab]')].find(
      (el) => el.textContent === 'By follow-up state'
    ) as HTMLElement;
    act(() => tab.click());

    expect(groupOrder()).toEqual(['Beta', 'Alpha', 'Gamma']);
    const legend = container.querySelector('[aria-label=Legend]')?.textContent;
    expect(legend).toContain('Needs attention');
    expect(legend).toContain('On track');
    expect(legend).toContain('Needs first contact');
    expect(
      container.querySelector(
        '[aria-label="Beta, Needs attention: 2 requests"]'
      )
    ).not.toBeNull();
  });

  it('accepts minimal PendingRequestChartItem records and toggles table view', () => {
    const minimalItems: PendingRequestChartItem[] = [
      {
        group: 'Alpha',
        followUp: 'on_track',
        progress: { reachedOut: 'Mon', invited: null, attended: null },
      },
      {
        group: 'Alpha',
        followUp: 'needs_attention',
        progress: { reachedOut: null, invited: null, attended: null },
      },
    ];

    act(() => {
      root.render(
        <PendingRequestsChart people={minimalItems} hasError={false} />
      );
    });

    expect(groupOrder()).toEqual(['Alpha']);
    const toggle = [...container.querySelectorAll('button')].find(
      (el) => el.textContent === 'View as table'
    ) as HTMLElement;
    act(() => toggle.click());

    expect(container.querySelector('table')?.textContent).toContain('Alpha');
    expect(container.querySelector('table')?.textContent).toContain('2');
  });
});
