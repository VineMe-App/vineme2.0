import React from 'react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import ChurchStep from '../ChurchStep';

const mockCreateUserProfile = jest.fn<(profile: any) => Promise<boolean>>();
const mockSubmitRequest = jest.fn<(request: any) => Promise<any>>();

jest.mock('react-native', () => ({
  Platform: { OS: 'ios', select: (obj: any) => obj.ios || obj.default },
  StyleSheet: { create: (styles: any) => styles },
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  ScrollView: 'ScrollView',
  Alert: { alert: jest.fn() },
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../../ui/LoadingSpinner', () => ({
  LoadingSpinner: 'LoadingSpinner',
}));
jest.mock('@/components/ui/Avatar', () => ({ Avatar: 'Avatar' }));
jest.mock('@/components/ui/Text', () => ({ Text: 'Text' }));
jest.mock('@/components/auth/AuthButton', () => ({ AuthButton: 'AuthButton' }));
jest.mock('../MissingServiceModal', () => ({
  MissingServiceModal: 'MissingServiceModal',
}));
jest.mock('@/services/supabase', () => ({ supabase: {} }));
jest.mock('@/services/churches', () => ({
  churchService: {
    getChurches: async () => ({ data: [], error: null }),
  },
}));
jest.mock('@/services/support', () => ({
  supportService: {
    submitMissingServiceRequest: (request: any) => mockSubmitRequest(request),
  },
}));
jest.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    user: { id: 'user-1' },
    createUserProfile: (profile: any) => mockCreateUserProfile(profile),
  }),
}));

describe('ChurchStep: requesting a church', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSubmitRequest.mockResolvedValue({ success: true });
    mockCreateUserProfile.mockResolvedValue(true);
  });

  it('saves the profile without a role and carries on', async () => {
    const onNext = jest.fn();
    const { UNSAFE_getByType } = render(
      <ChurchStep
        data={{ first_name: 'Robin', last_name: 'Requester' } as any}
        onNext={onNext}
        onBack={jest.fn()}
        canGoBack
        isLoading={false}
        error={null}
      />
    );
    await waitFor(() =>
      expect(UNSAFE_getByType('MissingServiceModal' as any)).toBeTruthy()
    );

    await act(async () => {
      await UNSAFE_getByType('MissingServiceModal' as any).props.onSubmit({
        churchName: 'New Church',
      });
    });

    expect(mockCreateUserProfile).toHaveBeenCalledTimes(1);
    expect(mockCreateUserProfile.mock.calls[0][0]).not.toHaveProperty('roles');

    const buttons = (Alert.alert as jest.Mock).mock.calls[0][2] as any[];
    buttons[0].onPress();
    expect(onNext).toHaveBeenCalledWith(
      expect.objectContaining({ requested_church: true })
    );
  });
});
