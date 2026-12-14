import React, { useMemo } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Text } from '../ui/Text';
import { LoadingSpinner } from '../ui/LoadingSpinner';
import { JoinRequestCard } from './JoinRequestCard';
import { EmptyState } from '../ui/EmptyState';
import { useGroupJoinRequests } from '../../hooks/useJoinRequests';
import { useGroupNotes } from '../../hooks/useGroupMembershipNotes';
import type {
  GroupMembershipNoteWithUser,
  GroupWithDetails,
} from '../../types/database';

const EMPTY_NOTES: GroupMembershipNoteWithUser[] = [];

interface JoinRequestsPanelProps {
  group: GroupWithDetails;
  leaderId: string;
  onRequestProcessed?: () => void;
}

export const JoinRequestsPanel: React.FC<JoinRequestsPanelProps> = ({
  group,
  leaderId,
  onRequestProcessed,
}) => {
  const {
    data: joinRequests,
    isLoading,
    error,
    refetch,
  } = useGroupJoinRequests(group.id, leaderId);

  const pendingRequests = useMemo(
    () => joinRequests?.filter((request) => request.status === 'pending') || [],
    [joinRequests]
  );

  const hasPendingRequests = pendingRequests.length > 0;

  const { data: groupNotes, isLoading: isLoadingGroupNotes } = useGroupNotes(
    group.id,
    leaderId,
    hasPendingRequests
  );

  const notesByMembershipId = useMemo(() => {
    const map = new Map<string, GroupMembershipNoteWithUser[]>();
    if (!groupNotes) return map;

    for (const note of groupNotes) {
      const existing = map.get(note.membership_id);
      if (existing) {
        existing.push(note);
      } else {
        map.set(note.membership_id, [note]);
      }
    }

    return map;
  }, [groupNotes]);

  const sortedNewcomers = useMemo(
    () =>
      [...pendingRequests].sort((a, b) => {
        const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
        return dateB - dateA; // Newest first
      }),
    [pendingRequests]
  );

  const handleRequestProcessed = () => {
    onRequestProcessed?.();
    refetch();
  };

  if (isLoading) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Requests</Text>
        <View style={styles.loadingContainer}>
          <LoadingSpinner size="small" />
          <Text style={styles.loadingText}>Loading requests...</Text>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Requests</Text>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>
            Failed to load requests. Please try again.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Requests</Text>
        {sortedNewcomers.length > 0 && (
          <View style={styles.countBadge}>
            <Text style={styles.countText}>{sortedNewcomers.length}</Text>
          </View>
        )}
      </View>

      {sortedNewcomers.length === 0 ? (
        <EmptyState
          title="No requests"
          message="Great job! Everyone has been followed up with."
          icon={null}
        />
      ) : (
        <ScrollView
          style={styles.requestsList}
          showsVerticalScrollIndicator={false}
        >
          {sortedNewcomers.map((request) => (
            <JoinRequestCard
              key={request.id}
              request={request}
              leaderId={leaderId}
              onRequestProcessed={handleRequestProcessed}
              notes={notesByMembershipId.get(request.id) ?? EMPTY_NOTES}
              isLoadingNotes={isLoadingGroupNotes}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1a1a1a',
  },
  countBadge: {
    marginLeft: 8,
    backgroundColor: '#ec4899',
    borderRadius: 12,
    minWidth: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  countText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  subtitle: {
    fontSize: 14,
    color: '#6b7280',
    marginBottom: 16,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  loadingText: {
    marginLeft: 12,
    fontSize: 16,
    color: '#666',
  },
  errorContainer: {
    padding: 32,
    alignItems: 'center',
  },
  errorText: {
    fontSize: 16,
    color: '#ff3b30',
    textAlign: 'center',
  },
  requestsList: {
    flex: 1,
    paddingBottom: 16,
  },
});
