import { CircleLoader } from '@/components/ui/CircleLoader';
import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { authService } from '../../services/auth';
import { useAuthStore } from '../../stores/auth';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Text } from '../../components/ui/Text';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  resolvePostVerificationRoute,
  sanitizeMobileRedirectPath,
} from '../../utils/emailVerificationRedirect';

function getSingleParam(
  value: string | string[] | undefined
): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default function VerifyEmailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { initialize, user } = useAuthStore();

  const rawRedirectPath = getSingleParam(params.redirect);
  const redirectPath = sanitizeMobileRedirectPath(rawRedirectPath) ?? undefined;
  const email = getSingleParam(params.email);

  const [isVerifying, setIsVerifying] = useState(true);
  const [isResending, setIsResending] = useState(false);
  const [verificationResult, setVerificationResult] = useState<{
    success: boolean;
    error?: string;
  } | null>(null);
  const redirectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    handleEmailVerification();
    return () => {
      if (redirectTimeoutRef.current) {
        clearTimeout(redirectTimeoutRef.current);
      }
    };
  }, []);

  const handleEmailVerification = async () => {
    try {
      // Extract tokens from URL parameters
      const accessToken = getSingleParam(params.access_token);
      const refreshToken = getSingleParam(params.refresh_token);

      if (!accessToken || !refreshToken) {
        setVerificationResult({
          success: false,
          error: 'Invalid verification link. Missing authentication tokens.',
        });
        setIsVerifying(false);
        return;
      }

      // Handle the email verification
      const result = await authService.handleEmailVerification(
        accessToken,
        refreshToken
      );

      setVerificationResult(result);

      if (result.success) {
        // Reinitialize auth state to reflect the verified user
        const { user: currentUser, loadUserProfile } = useAuthStore.getState();
        if (currentUser) {
          const refreshedUser = await authService.getCurrentUser();
          if (refreshedUser) {
            useAuthStore.setState({ user: refreshedUser });
            await loadUserProfile();
          }
        }
        await initialize();
        await useAuthStore.getState().loadUserProfile();

        await AsyncStorage.setItem('email_linked_success', '1');

        const latestProfile = useAuthStore.getState().userProfile;
        const target = resolvePostVerificationRoute({
          onboardingComplete: latestProfile?.onboarding_complete === true,
          redirectPath,
          email,
        });

        // Show success message briefly before redirecting
        redirectTimeoutRef.current = setTimeout(() => {
          router.replace(target as any);
        }, 2000);
      } else {
        setIsVerifying(false);
      }
    } catch (error) {
      console.error('Email verification error:', error);
      setVerificationResult({
        success: false,
        error: 'An unexpected error occurred during verification.',
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResendEmail = async () => {
    if (isResending) return;
    setIsResending(true);
    try {
      const pendingEmail =
        email ||
        (await AsyncStorage.getItem('pending_email_verification')) ||
        undefined;
      const result = await authService.resendVerificationEmail({
        email: pendingEmail,
        redirectPath,
      });

      if (result.success) {
        Alert.alert(
          'Email Sent',
          'A new verification email has been sent. Please check your inbox.',
          [{ text: 'OK' }]
        );
      } else {
        Alert.alert(
          'Error',
          result.error || 'Failed to resend verification email.',
          [{ text: 'OK' }]
        );
      }
    } catch {
      Alert.alert(
        'Error',
        'Failed to resend verification email. Please try again.',
        [{ text: 'OK' }]
      );
    } finally {
      setIsResending(false);
    }
  };

  const handleReturnToSignIn = () => {
    if (useAuthStore.getState().user) {
      router.replace('/(tabs)/profile/communication');
    } else {
      router.replace('/(auth)/welcome');
    }
  };

  if (isVerifying) {
    return (
      <View style={styles.container}>
        <Card style={styles.card}>
          <View style={styles.content}>
            <CircleLoader size={36} />
            <Text style={styles.title}>Verifying Your Email</Text>
            <Text style={styles.message}>
              Please wait while we verify your email address...
            </Text>
          </View>
        </Card>
      </View>
    );
  }

  if (verificationResult?.success) {
    return (
      <View style={styles.container}>
        <Card style={styles.card}>
          <View style={styles.content}>
            <View style={styles.iconContainer}>
              <Ionicons name="checkmark-circle" size={64} color="#ff0083" />
            </View>
            <Text style={styles.title}>Email Verified!</Text>
            <Text style={styles.message}>
              Your email has been successfully verified. Redirecting you now...
            </Text>
          </View>
        </Card>
      </View>
    );
  }

  // Verification failed
  return (
    <View style={styles.container}>
      <Card style={styles.card}>
        <View style={styles.content}>
          <View style={styles.iconContainer}>
            <Ionicons name="alert-circle" size={64} color="#FF3B30" />
          </View>
          <Text style={styles.title}>Verification Failed</Text>
          <Text style={styles.message}>
            {verificationResult?.error ||
              'Unable to verify your email address.'}
          </Text>

          <View style={styles.buttonContainer}>
            <Button
              title="Resend Verification Email"
              onPress={handleResendEmail}
              loading={isResending}
              disabled={isResending}
              style={styles.button}
            />
            <Button
              title={
                user ? 'Return to Communication Settings' : 'Return to Sign In'
              }
              onPress={handleReturnToSignIn}
              variant="outline"
              style={styles.button}
            />
          </View>
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    padding: 24,
  },
  content: {
    alignItems: 'center',
  },
  iconContainer: {
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
    textAlign: 'center',
  },
  message: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  buttonContainer: {
    width: '100%',
    gap: 12,
  },
  button: {
    width: '100%',
  },
});
