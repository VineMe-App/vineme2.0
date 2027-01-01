import React from 'react';
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { MembershipNotesSection } from '../MembershipNotesSection';
import type { GroupMembershipNoteWithUser } from '../../../types/database';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../../ui/Text', () => {
  const { Text } = require('react-native');
  return { Text };
});
jest.mock('../../ui/Button', () => ({ Button: () => null }));
jest.mock('../../../hooks/useGroupMembershipNotes', () => ({
  useMembershipNotes: () => ({ data: undefined, isLoading: false }),
  useCreateManualNote: () => ({ isPending: false }),
}));

const note = (
  fields: Partial<GroupMembershipNoteWithUser>
): GroupMembershipNoteWithUser =>
  ({
    id: 'note-1',
    membership_id: 'membership-1',
    group_id: 'group-1',
    user_id: 'user-1',
    created_by_user_id: 'admin-1',
    note_type: 'clergy_note',
    created_at: '2026-04-01T10:00:00.000Z',
    acted_as: 'admin',
    created_by: { name: 'Ada Admin' },
    user: { name: 'Mia Member' },
    ...fields,
  }) as GroupMembershipNoteWithUser;

const show = (notes: GroupMembershipNoteWithUser[]) => {
  const screen = render(
    <MembershipNotesSection
      membershipId="membership-1"
      groupId="group-1"
      userId="user-1"
      leaderId="leader-1"
      notes={notes}
    />
  );
  fireEvent.press(screen.getByText('Notes'));
  return screen;
};

describe('clergy notes in the Notes list', () => {
  it('shows a clergy note as from clergy', () => {
    const screen = show([note({ note_text: 'Left a voicemail' })]);
    expect(screen.getByText('Left a voicemail')).toBeTruthy();
    expect(screen.getByText('Ada Admin (clergy)')).toBeTruthy();
  });

  it('says who was spoken to, with the note underneath', () => {
    const screen = show([
      note({ note_text: 'Coming on Tuesday', spoken_to: true }),
    ]);
    expect(screen.getByText('Spoke to Mia Member')).toBeTruthy();
    expect(screen.getByText('Coming on Tuesday')).toBeTruthy();
  });

  it('does not repeat itself when the tick has no note', () => {
    const screen = show([
      note({ note_text: 'Spoke to them', spoken_to: true }),
    ]);
    expect(screen.getByText('Spoke to Mia Member')).toBeTruthy();
    expect(screen.queryByText('Spoke to them')).toBeNull();
  });

  it("leaves a leader's own note as it was", () => {
    const screen = show([
      note({
        note_type: 'manual',
        note_text: 'Rang them',
        acted_as: 'leader',
        created_by: {
          name: 'Lena Leader',
        } as GroupMembershipNoteWithUser['created_by'],
      }),
    ]);
    expect(screen.getByText('Rang them')).toBeTruthy();
    expect(screen.getByText('Lena Leader')).toBeTruthy();
  });
});
