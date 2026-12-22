import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ChurchCalendarEntry } from '@vineme/shared';
import { bookFreePlaces, fetchChurchCalendar } from '@/services/churchCalendar';

export function useChurchCalendar(accountId: string) {
  const client = useQueryClient();
  const queryKey = ['church-event-calendar', accountId];
  const calendar = useQuery({
    queryKey,
    queryFn: () => fetchChurchCalendar(accountId),
    enabled: !!accountId,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchInterval: 60_000,
    networkMode: 'always',
  });
  const booking = useMutation({
    mutationFn: ({ id, quantity }: { id: string; quantity: number }) =>
      bookFreePlaces(accountId, id, quantity),
    networkMode: 'always',
    retry: false,
    gcTime: 0,
    onMutate: async () => {
      await client.cancelQueries({ queryKey });
    },
    onSuccess: (codes, { id }) => {
      // Don't recreate a previous account's cache after sign-out.
      client.setQueriesData<ChurchCalendarEntry[]>({ queryKey }, (rows) =>
        rows?.map((row) =>
          row.listing_id === id ? { ...row, ticket_codes: codes } : row
        )
      );
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey });
    },
  });
  return { calendar, booking };
}
