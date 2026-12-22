import type { ChurchCalendarEntry } from '@vineme/shared';
import { supabase } from './supabase';

export async function fetchChurchCalendar(accountId: string) {
  const { data, error } = await supabase.rpc('my_church_event_calendar', {
    p_account_id: accountId,
  });
  if (error || !Array.isArray(data)) throw new Error('Calendar unavailable');
  return data as ChurchCalendarEntry[];
}

export async function bookFreePlaces(
  accountId: string,
  listingId: string,
  quantity: number
) {
  const { data, error } = await supabase.rpc('reserve_free_church_event', {
    p_account_id: accountId,
    p_listing_id: listingId,
    p_quantity: quantity,
  });
  if (error?.code === 'P0001')
    throw new Error(
      'There aren’t enough places left. Check the available tickets.'
    );
  if (error?.code === 'P0002')
    throw new Error('This event is no longer available.');
  if (error?.code === '23505')
    throw new Error(
      'You have already booked. Open My tickets to see your booking.'
    );
  if (error || !Array.isArray(data) || data.length !== quantity)
    throw new Error(
      'We couldn’t confirm your booking. Check My tickets or retry the same quantity.'
    );
  return data as string[];
}
