import fs from 'fs';
import path from 'path';
import React from 'react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JoinRequestsPanel } from '../JoinRequestsPanel';
import { MembershipNotesSection } from '../MembershipNotesSection';
import { noteKeys } from '../../../hooks/useGroupMembershipNotes';
import { groupMembershipNotesService } from '../../../services/groupMembershipNotes';
import { joinRequestService } from '../../../services/joinRequests';
import type {
  GroupJoinRequestWithUser,
  GroupMembershipNoteWithUser,
  GroupWithDetails,
} from '../../../types/database';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));

jest.mock('../ArchiveRequestModal', () => ({
  ArchiveRequestModal: () => null,
}));

jest.mock('../../ui/Avatar', () => ({
  Avatar: () => null,
}));

jest.mock('../../ui/LoadingSpinner', () => ({
  LoadingSpinner: () => null,
}));

jest.mock('../../ui/Card', () => {
  const ReactLocal = require('react');
  const { View } = require('react-native');
  return {
    Card: ({ children }: { children: React.ReactNode }) =>
      ReactLocal.createElement(View, null, children),
  };
});

jest.mock('../../ui/Badge', () => {
  const ReactLocal = require('react');
  const { Text } = require('react-native');
  return {
    Badge: ({ children }: { children: React.ReactNode }) =>
      ReactLocal.createElement(Text, null, children),
  };
});

jest.mock('../../ui/Text', () => {
  const ReactLocal = require('react');
  const { Text } = require('react-native');
  return {
    Text: ({ children, ...props }: { children?: React.ReactNode }) =>
      ReactLocal.createElement(Text, props, children),
  };
});

jest.mock('../../ui/Button', () => {
  const ReactLocal = require('react');
  const { TouchableOpacity, Text } = require('react-native');
  return {
    Button: ({
      title,
      onPress,
      disabled,
    }: {
      title: string;
      onPress?: () => void;
      disabled?: boolean;
    }) =>
      ReactLocal.createElement(
        TouchableOpacity,
        { onPress, disabled, accessibilityRole: 'button' },
        ReactLocal.createElement(Text, null, title)
      ),
  };
});

jest.mock('../../ui/EmptyState', () => {
  const ReactLocal = require('react');
  const { View, Text } = require('react-native');
  return {
    EmptyState: ({ title, message }: { title: string; message: string }) =>
      ReactLocal.createElement(
        View,
        null,
        ReactLocal.createElement(Text, null, title),
        ReactLocal.createElement(Text, null, message)
      ),
  };
});

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

const buildGroup = (id = 'group-1'): GroupWithDetails => ({
  id,
  title: 'Test Group',
  description: 'A test group',
  meeting_day: 'Wednesday',
  meeting_time: '19:00',
  location: {},
  service_id: 'service-1',
  church_id: 'church-1',
  status: 'approved',
  at_capacity: false,
  created_at: '2026-01-01T00:00:00Z',
});

const buildPendingRequest = (
  id: string,
  userId: string,
  firstName: string,
  createdAt: string
): GroupJoinRequestWithUser => ({
  id,
  group_id: 'group-1',
  user_id: userId,
  status: 'pending',
  created_at: createdAt,
  journey_status: null,
  user: {
    id: userId,
    first_name: firstName,
    last_name: 'Tester',
    name: `${firstName} Tester`,
    roles: ['user'],
    created_at: '2026-01-01T00:00:00Z',
  },
});

const buildNote = (
  id: string,
  membershipId: string,
  userId: string,
  noteText: string,
  createdAt: string
): GroupMembershipNoteWithUser => ({
  id,
  membership_id: membershipId,
  group_id: 'group-1',
  user_id: userId,
  note_type: 'manual',
  note_text: noteText,
  created_by_user_id: 'leader-1',
  created_at: createdAt,
  created_by: {
    id: 'leader-1',
    first_name: 'Leader',
    last_name: 'One',
    name: 'Leader One',
    roles: ['user', 'group_leader'],
    created_at: '2026-01-01T00:00:00Z',
  },
});

describe('JoinRequestsPanel batch-loaded group notes', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it('triggers 1 getGroupNotes query and 0 getMembershipNotes queries for N pending requests', async () => {
    const requests = [
      buildPendingRequest('req-1', 'user-1', 'Alice', '2026-01-03T10:00:00Z'),
      buildPendingRequest('req-2', 'user-2', 'Bob', '2026-01-02T10:00:00Z'),
      buildPendingRequest('req-3', 'user-3', 'Cara', '2026-01-01T10:00:00Z'),
    ];
    const notes: GroupMembershipNoteWithUser[] = [
      buildNote(
        'note-1',
        'req-1',
        'user-1',
        'Newest note for Alice',
        '2026-01-04T12:00:00Z'
      ),
      buildNote(
        'note-2',
        'req-1',
        'user-1',
        'Earlier note for Alice',
        '2026-01-04T10:00:00Z'
      ),
      buildNote(
        'note-3',
        'req-2',
        'user-2',
        'Follow-up for Bob',
        '2026-01-03T11:00:00Z'
      ),
    ];

    jest
      .spyOn(joinRequestService, 'getGroupJoinRequests')
      .mockResolvedValue({ data: requests, error: null });
    const getGroupNotesSpy = jest
      .spyOn(groupMembershipNotesService, 'getGroupNotes')
      .mockResolvedValue({ data: notes, error: null });
    const getMembershipNotesSpy = jest
      .spyOn(groupMembershipNotesService, 'getMembershipNotes')
      .mockResolvedValue({ data: [], error: null });

    const queryClient = createQueryClient();
    const { getAllByText, getByText, queryByText } = render(
      <QueryClientProvider client={queryClient}>
        <JoinRequestsPanel group={buildGroup()} leaderId="leader-1" />
      </QueryClientProvider>
    );

    // Wait for pending requests and batch notes to load
    await waitFor(() => {
      expect(getGroupNotesSpy).toHaveBeenCalledTimes(1);
    });
    expect(getGroupNotesSpy).toHaveBeenCalledWith('group-1', 'leader-1');
    expect(getMembershipNotesSpy).not.toHaveBeenCalled();

    // Collapsed badges show accurate counts (each of the 3 cards renders journey steps 1, 2, 3,
    // plus req-1 has a '2' note badge and req-2 has a '1' note badge, req-3 has 0)
    await waitFor(() => {
      expect(getAllByText('2')).toHaveLength(4);
      expect(getAllByText('1')).toHaveLength(4);
    });

    // Notes content is collapsed initially
    expect(queryByText('Newest note for Alice')).toBeNull();

    // Expand first card's Notes section without triggering any new query
    const notesHeaders = getAllByText('Notes');
    expect(notesHeaders).toHaveLength(3);
    fireEvent.press(notesHeaders[0]);

    expect(getByText('Newest note for Alice')).toBeTruthy();
    expect(getByText('Earlier note for Alice')).toBeTruthy();
    expect(getMembershipNotesSpy).not.toHaveBeenCalled();
    expect(getGroupNotesSpy).toHaveBeenCalledTimes(1);
  });

  it('triggers 0 group_membership_notes queries when there are 0 pending requests', async () => {
    jest
      .spyOn(joinRequestService, 'getGroupJoinRequests')
      .mockResolvedValue({ data: [], error: null });
    const getGroupNotesSpy = jest
      .spyOn(groupMembershipNotesService, 'getGroupNotes')
      .mockResolvedValue({ data: [], error: null });
    const getMembershipNotesSpy = jest
      .spyOn(groupMembershipNotesService, 'getMembershipNotes')
      .mockResolvedValue({ data: [], error: null });

    const queryClient = createQueryClient();
    const { getByText } = render(
      <QueryClientProvider client={queryClient}>
        <JoinRequestsPanel group={buildGroup()} leaderId="leader-1" />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(getByText('No requests')).toBeTruthy();
    });

    expect(getGroupNotesSpy).not.toHaveBeenCalled();
    expect(getMembershipNotesSpy).not.toHaveBeenCalled();
  });

  it('invalidates noteKeys.group and updates note list and badge count after adding a manual note', async () => {
    const requests = [
      buildPendingRequest('req-1', 'user-1', 'Alice', '2026-01-03T10:00:00Z'),
    ];
    let currentNotes: GroupMembershipNoteWithUser[] = [
      buildNote(
        'note-1',
        'req-1',
        'user-1',
        'Initial note',
        '2026-01-04T10:00:00Z'
      ),
    ];

    jest
      .spyOn(joinRequestService, 'getGroupJoinRequests')
      .mockResolvedValue({ data: requests, error: null });
    const getGroupNotesSpy = jest
      .spyOn(groupMembershipNotesService, 'getGroupNotes')
      .mockImplementation(async () => ({
        data: [...currentNotes],
        error: null,
      }));
    const getMembershipNotesSpy = jest
      .spyOn(groupMembershipNotesService, 'getMembershipNotes')
      .mockResolvedValue({ data: [], error: null });
    const createManualNoteSpy = jest
      .spyOn(groupMembershipNotesService, 'createManualNote')
      .mockImplementation(async (noteData) => {
        const created = buildNote(
          'note-2',
          noteData.membership_id,
          noteData.user_id,
          noteData.note_text,
          '2026-01-04T12:00:00Z'
        );
        currentNotes = [created, ...currentNotes];
        return { data: created, error: null };
      });

    const queryClient = createQueryClient();
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

    const { getAllByText, getByText, getByPlaceholderText } = render(
      <QueryClientProvider client={queryClient}>
        <JoinRequestsPanel group={buildGroup()} leaderId="leader-1" />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(getGroupNotesSpy).toHaveBeenCalledTimes(1);
      // 1 panel requests badge '1' + 1 journey step '1' + 1 note badge '1'
      expect(getAllByText('1')).toHaveLength(3);
      // 1 journey step '2' + 0 note badges '2'
      expect(getAllByText('2')).toHaveLength(1);
    });

    // Expand notes section and add a new note
    fireEvent.press(getByText('Notes'));
    expect(getByText('Initial note')).toBeTruthy();

    fireEvent.press(getByText('Add a note'));
    fireEvent.changeText(
      getByPlaceholderText('Enter your note...'),
      'Called and left voicemail'
    );
    fireEvent.press(getByText('Save Note'));

    await waitFor(() => {
      expect(createManualNoteSpy).toHaveBeenCalledTimes(1);
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: noteKeys.group('group-1'),
    });

    await waitFor(() => {
      expect(getByText('Called and left voicemail')).toBeTruthy();
      // Badge count incremented from 1 to 2 (1 journey step '2' + 1 note badge '2')
      expect(getAllByText('2')).toHaveLength(2);
      // Panel requests badge '1' + journey step '1' remain (note badge '1' gone)
      expect(getAllByText('1')).toHaveLength(2);
    });
    expect(getMembershipNotesSpy).not.toHaveBeenCalled();
  });

  it('keeps MembershipNotesSection backwards-compatible when preloaded notes are omitted', async () => {
    const membershipNotes = [
      buildNote(
        'note-standalone',
        'mem-99',
        'user-99',
        'Standalone modal note',
        '2026-01-04T10:00:00Z'
      ),
    ];
    const getMembershipNotesSpy = jest
      .spyOn(groupMembershipNotesService, 'getMembershipNotes')
      .mockResolvedValue({ data: membershipNotes, error: null });

    const queryClient = createQueryClient();
    const { getByText } = render(
      <QueryClientProvider client={queryClient}>
        <MembershipNotesSection
          membershipId="mem-99"
          groupId="group-1"
          userId="user-99"
          leaderId="leader-1"
        />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(getMembershipNotesSpy).toHaveBeenCalledTimes(1);
      expect(getByText('1')).toBeTruthy();
    });

    fireEvent.press(getByText('Notes'));
    expect(getByText('Standalone modal note')).toBeTruthy();
  });

  it('regression guard: JoinRequestsPanel batch-loads via useGroupNotes and passes notes to JoinRequestCard', () => {
    const panelSource = fs.readFileSync(
      path.resolve(__dirname, '../JoinRequestsPanel.tsx'),
      'utf8'
    );
    expect(panelSource).toMatch(/\buseGroupNotes\s*\(/);
    expect(panelSource).not.toMatch(/\buseMembershipNotes\s*\(/);
    expect(panelSource).toMatch(/notes=\{/);
  });
});
