import fs from 'fs';
import path from 'path';
import React from 'react';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { render, fireEvent, act, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Alert } from 'react-native';
import { FriendsList } from '../FriendsList';
import { FriendSearch } from '../FriendSearch';
import { userService } from '../../../services/users';
import {
  friendshipService,
  type FriendshipStatusDetails,
} from '../../../services/friendships';
import { supabase } from '../../../services/supabase';

jest.mock('react-native', () => {
  const ReactActual = require('react');
  return {
    Platform: {
      OS: 'ios',
      select: jest.fn((obj: any) => obj.ios || obj.default),
    },
    StyleSheet: {
      create: jest.fn((styles: any) => styles),
      flatten: jest.fn((styles: any) => styles),
    },
    View: 'View',
    Text: 'Text',
    TouchableOpacity: 'TouchableOpacity',
    TextInput: 'TextInput',
    ScrollView: 'ScrollView',
    Modal: 'Modal',
    Alert: {
      alert: jest.fn(),
    },
    FlatList: ({
      data = [],
      renderItem,
      keyExtractor,
      ListEmptyComponent,
    }: any) => {
      if (!data.length) {
        return ListEmptyComponent || null;
      }
      return ReactActual.createElement(
        'View',
        { testID: 'mock-flatlist' },
        data.map((item: any, index: number) =>
          ReactActual.createElement(
            'View',
            { key: keyExtractor ? keyExtractor(item, index) : String(index) },
            renderItem({ item, index })
          )
        )
      );
    },
  };
});

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
  },
}));

jest.mock('../../../theme/provider/useTheme', () => ({
  useTheme: () => ({
    theme: {
      colors: {
        text: { primary: '#2C2235', secondary: '#6b7280' },
      },
      typography: {
        fontFamily: { regular: 'System', medium: 'System' },
      },
    },
  }),
}));

jest.mock('../../ui/Avatar', () => ({
  Avatar: 'Avatar',
}));

jest.mock('../FriendCard', () => ({
  FriendCard: 'FriendCard',
}));

jest.mock('../FriendRequestCard', () => ({
  FriendRequestCard: 'FriendRequestCard',
}));

const mockCurrentUser = { id: 'current-user' };

jest.mock('../../../hooks/useAuth', () => ({
  useAuth: () => ({ user: mockCurrentUser }),
}));

jest.mock('../../../services/supabase', () => ({
  supabase: {
    from: jest.fn(),
  },
}));

const createWrapper = (queryClient: QueryClient) => {
  const Wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return Wrapper;
};

const makeUser = (id: string, first: string, last: string) => ({
  id,
  first_name: first,
  last_name: last,
  name: `${first} ${last}`,
  church_id: 'church-1',
});

describe('Friend search regression guards (static checks)', () => {
  const readComponent = (filename: string) =>
    fs.readFileSync(path.resolve(__dirname, '..', filename), 'utf8');

  it('FriendsList debounces search and batches statuses without per-row useFriendshipStatus', () => {
    const source = readComponent('FriendsList.tsx');
    const itemStart = source.indexOf('function UserSearchItem');
    expect(itemStart).toBeGreaterThan(-1);
    const itemSection = source.slice(
      itemStart,
      source.indexOf('const styles =', itemStart)
    );

    expect(source).toMatch(/\buseDebouncedValue\s*\(/);
    expect(source).toMatch(/\buseFriendshipStatuses\s*\(/);
    expect(itemSection).not.toMatch(/\buseFriendshipStatus\s*\(/);
  });

  it('FriendSearch debounces search and batches statuses without per-row useFriendshipStatus', () => {
    const source = readComponent('FriendSearch.tsx');
    const itemStart = source.indexOf('function UserSearchItem');
    expect(itemStart).toBeGreaterThan(-1);
    const itemSection = source.slice(
      itemStart,
      source.indexOf('const styles =', itemStart)
    );

    expect(source).toMatch(/\buseDebouncedValue\s*\(/);
    expect(source).toMatch(/\buseFriendshipStatuses\s*\(/);
    expect(itemSection).not.toMatch(/\buseFriendshipStatus\s*\(/);
  });
});

describe.each([
  {
    name: 'FriendsList',
    renderComponent: (queryClient: QueryClient, userId?: string) =>
      render(
        React.createElement(FriendsList, {
          showSearch: true,
          userId,
        }),
        { wrapper: createWrapper(queryClient) }
      ),
  },
  {
    name: 'FriendSearch',
    renderComponent: (queryClient: QueryClient, userId?: string) =>
      render(
        React.createElement(FriendSearch, {
          userId,
        }),
        { wrapper: createWrapper(queryClient) }
      ),
  },
])(
  '$name debounced search and batched friendship statuses',
  ({ renderComponent }) => {
    let queryClient: QueryClient;

    beforeEach(() => {
      jest.useFakeTimers();
      jest.clearAllMocks();
      queryClient = new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: 0 },
          mutations: { retry: false },
        },
      });

      jest.spyOn(friendshipService, 'getFriends').mockResolvedValue({
        data: [],
        error: null,
      });
      jest.spyOn(friendshipService, 'getSentFriendRequests').mockResolvedValue({
        data: [],
        error: null,
      });
      jest
        .spyOn(friendshipService, 'getReceivedFriendRequests')
        .mockResolvedValue({
          data: [],
          error: null,
        });
    });

    afterEach(() => {
      queryClient.clear();
      jest.restoreAllMocks();
      jest.useRealTimers();
    });

    it('debounces rapid typing of "Jordan", shows Searching... without No users found flash, and batches status lookup', async () => {
      const returnedUsers = Array.from({ length: 10 }, (_, idx) =>
        makeUser(`user-${idx + 1}`, 'Jordan', `Member${idx + 1}`)
      );

      const searchSpy = jest
        .spyOn(userService, 'searchUsers')
        .mockResolvedValue({ data: returnedUsers, error: null });
      const batchStatusSpy = jest
        .spyOn(friendshipService, 'getFriendshipStatuses')
        .mockResolvedValue({ data: {}, error: null });
      const singleStatusSpy = jest.spyOn(
        friendshipService,
        'getFriendshipStatus'
      );

      const screen = renderComponent(queryClient, 'other-profile-owner');
      const input = screen.getByPlaceholderText('Search name');

      for (const partial of ['J', 'Jo', 'Jor', 'Jord', 'Jorda', 'Jordan']) {
        fireEvent.changeText(input, partial);
        expect(input.props.value).toBe(partial);
        if (partial.length >= 2) {
          expect(screen.getByText('Searching...')).toBeTruthy();
          expect(screen.queryByText('No users found')).toBeNull();
        }
        act(() => {
          jest.advanceTimersByTime(50);
        });
      }

      // Still within debounce window after last keystroke
      expect(searchSpy).not.toHaveBeenCalled();
      expect(batchStatusSpy).not.toHaveBeenCalled();

      // Complete the 300ms debounce window and flush dependent batched status query
      await act(async () => {
        await jest.advanceTimersByTimeAsync(250);
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });

      expect(searchSpy).toHaveBeenCalledTimes(1);
      expect(batchStatusSpy).toHaveBeenCalledTimes(1);

      expect(searchSpy).toHaveBeenCalledWith('Jordan');
      // Must always resolve against currentUser.id, not the parent userId prop
      expect(batchStatusSpy).toHaveBeenCalledWith(
        'current-user',
        expect.arrayContaining(returnedUsers.map((u) => u.id))
      );
      expect(singleStatusSpy).not.toHaveBeenCalled();
    });

    it('cancels pending debounce timer and returns to 2-character prompt when query shrinks below 2 chars', async () => {
      const searchSpy = jest
        .spyOn(userService, 'searchUsers')
        .mockResolvedValue({ data: [], error: null });

      const screen = renderComponent(queryClient);
      const input = screen.getByPlaceholderText('Search name');

      fireEvent.changeText(input, 'Jordan');
      expect(screen.getByText('Searching...')).toBeTruthy();

      act(() => {
        jest.advanceTimersByTime(150);
      });
      fireEvent.changeText(input, 'J');

      expect(
        screen.getByText('Enter at least 2 characters to search')
      ).toBeTruthy();

      await act(async () => {
        jest.advanceTimersByTime(500);
      });

      expect(searchSpy).not.toHaveBeenCalled();
    });

    it('renders identical Add, Sent, and hidden button states across all friendship statuses and handles incoming rejected accept', async () => {
      const users = [
        makeUser('current-user', 'Self', 'User'),
        makeUser('u-accepted', 'Accepted', 'Friend'),
        makeUser('u-out-pending', 'OutPending', 'User'),
        makeUser('u-in-pending', 'InPending', 'User'),
        makeUser('u-out-rejected', 'OutRejected', 'User'),
        makeUser('u-in-rejected', 'InRejected', 'User'),
        makeUser('u-none', 'Stranger', 'User'),
      ];

      const statuses: Record<string, FriendshipStatusDetails> = {
        'u-accepted': {
          status: 'accepted',
          direction: 'outgoing',
          friendshipId: 'f1',
          userId: 'current-user',
          friendId: 'u-accepted',
        },
        'u-out-pending': {
          status: 'pending',
          direction: 'outgoing',
          friendshipId: 'f2',
          userId: 'current-user',
          friendId: 'u-out-pending',
        },
        'u-in-pending': {
          status: 'pending',
          direction: 'incoming',
          friendshipId: 'f3',
          userId: 'u-in-pending',
          friendId: 'current-user',
        },
        'u-out-rejected': {
          status: 'rejected',
          direction: 'outgoing',
          friendshipId: 'f4',
          userId: 'current-user',
          friendId: 'u-out-rejected',
        },
        'u-in-rejected': {
          status: 'rejected',
          direction: 'incoming',
          friendshipId: 'f5',
          userId: 'u-in-rejected',
          friendId: 'current-user',
        },
      };

      jest
        .spyOn(userService, 'searchUsers')
        .mockResolvedValue({ data: users, error: null });
      const batchStatusSpy = jest
        .spyOn(friendshipService, 'getFriendshipStatuses')
        .mockResolvedValue({ data: { ...statuses }, error: null });
      const acceptRejectedSpy = jest
        .spyOn(friendshipService, 'acceptRejectedFriendRequest')
        .mockImplementation(async () => {
          statuses['u-in-rejected'] = {
            ...statuses['u-in-rejected'],
            status: 'accepted',
          };
          batchStatusSpy.mockResolvedValue({
            data: { ...statuses },
            error: null,
          });
          return { data: {} as any, error: null };
        });
      const sendRequestSpy = jest
        .spyOn(friendshipService, 'sendFriendRequest')
        .mockImplementation(async (_userId, friendId) => {
          statuses[friendId] = {
            status: 'pending',
            direction: 'outgoing',
            friendshipId: 'f-new',
            userId: 'current-user',
            friendId,
          };
          batchStatusSpy.mockResolvedValue({
            data: { ...statuses },
            error: null,
          });
          return { data: {} as any, error: null };
        });

      const screen = renderComponent(queryClient);
      const input = screen.getByPlaceholderText('Search name');
      fireEvent.changeText(input, 'User');

      await act(async () => {
        await jest.advanceTimersByTimeAsync(300);
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(50);
      });
      expect(batchStatusSpy).toHaveBeenCalledTimes(1);

      const list = within(screen.getByTestId('mock-flatlist'));

      // Expected buttons inside search results list:
      // - current-user (self): hidden
      // - u-accepted: hidden
      // - u-out-pending: Sent (1)
      // - u-in-pending: hidden
      // - u-out-rejected: Add (1)
      // - u-in-rejected: Add (2)
      // - u-none: Add (3)
      expect(list.getAllByText('Add')).toHaveLength(3);
      expect(list.getAllByText('Sent')).toHaveLength(1);

      // Tap Add on u-in-rejected (2nd Add button, index 1) -> calls acceptRejectedFriendRequest directly
      const addButtons = list.getAllByText('Add');
      await act(async () => {
        fireEvent.press(addButtons[1], { stopPropagation: jest.fn() });
        await jest.advanceTimersByTimeAsync(0);
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });

      expect(acceptRejectedSpy).toHaveBeenCalledWith(
        'current-user',
        'u-in-rejected'
      );
      expect(Alert.alert).toHaveBeenCalledWith(
        'Success',
        'Friend request accepted!'
      );
      // Now u-in-rejected is accepted -> 2 Add buttons remain
      expect(list.getAllByText('Add')).toHaveLength(2);

      // Tap Add on u-none (now last Add button, index 1) -> shows confirmation alert, confirm Send
      (Alert.alert as jest.Mock).mockClear();
      const remainingAddButtons = list.getAllByText('Add');
      fireEvent.press(remainingAddButtons[1], { stopPropagation: jest.fn() });

      expect(Alert.alert).toHaveBeenCalledWith(
        'Send Friend Request',
        expect.stringContaining('Stranger User'),
        expect.any(Array)
      );
      const alertButtons = (Alert.alert as jest.Mock).mock.calls[0][2] as any[];
      const sendButton = alertButtons.find((b) => b.text === 'Send');
      await act(async () => {
        sendButton.onPress();
        await jest.advanceTimersByTimeAsync(0);
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });

      expect(sendRequestSpy).toHaveBeenCalledWith('current-user', 'u-none');
      // Now u-none is outgoing pending -> 1 Add button left, 2 Sent badges
      expect(list.getAllByText('Add')).toHaveLength(1);
      expect(list.getAllByText('Sent')).toHaveLength(2);
    });
  }
);

describe('Before-and-after Supabase query-count benchmark for 6-character search returning 10 users', () => {
  const mockFrom = supabase.from as jest.MockedFunction<any>;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('drops from 11 calls per keystroke (55 total) to 2 calls per pause (1 users + 1 friendships)', async () => {
    const tenUsers = Array.from({ length: 10 }, (_, idx) => ({
      id: `target-${idx + 1}`,
      first_name: 'Jordan',
      last_name: `User${idx + 1}`,
      avatar_url: null,
      church_id: 'church-1',
    }));

    const tenFriendships = tenUsers.slice(0, 5).map((u, idx) => ({
      id: `f-${idx + 1}`,
      user_id: idx % 2 === 0 ? 'current-user' : u.id,
      friend_id: idx % 2 === 0 ? u.id : 'current-user',
      status: idx === 0 ? 'accepted' : 'pending',
    }));

    let queryCount = 0;

    mockFrom.mockImplementation((table: string) => {
      queryCount += 1;
      const chain: any = {
        select: () => chain,
        or: () => chain,
        limit: () => Promise.resolve({ data: tenUsers, error: null }),
        single: () => Promise.resolve({ data: tenFriendships[0], error: null }),
        then: (resolve: any) =>
          resolve({
            data: table === 'friendships' ? tenFriendships : tenUsers,
            error: null,
          }),
      };
      return chain;
    });

    // BEFORE: typing "Jordan" triggers search on each keystroke >= 2 chars ("Jo", "Jor", "Jord", "Jorda", "Jordan")
    // Each keystroke runs 1 users query + 10 per-row getFriendshipStatus queries = 11 queries/keystroke (55 total)
    const keystrokes = ['Jo', 'Jor', 'Jord', 'Jorda', 'Jordan'];
    queryCount = 0;
    for (const q of keystrokes) {
      const searchRes = await userService.searchUsers(q);
      for (const u of searchRes.data || []) {
        await friendshipService.getFriendshipStatus('current-user', u.id!);
      }
    }
    const beforeTotalQueries = queryCount;
    expect(beforeTotalQueries).toBe(55); // 11 calls per keystroke * 5 keystrokes

    // AFTER: debounced search runs 1 users query after pause + 1 batched getFriendshipStatuses query = 2 queries total
    queryCount = 0;
    const debouncedSearchRes = await userService.searchUsers('Jordan');
    const targetIds = (debouncedSearchRes.data || []).map((u) => u.id!);
    const batchedStatuses = await friendshipService.getFriendshipStatuses(
      'current-user',
      targetIds
    );
    const afterTotalQueries = queryCount;

    expect(afterTotalQueries).toBe(2);
    expect(Object.keys(batchedStatuses.data || {})).toHaveLength(5);
  });
});
