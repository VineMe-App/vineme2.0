import React, { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme/provider/useTheme';
import { Text } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { TicketCode } from '../TicketCode';
import {
  maxTickets,
  tickets,
  useEventDemo,
  type CalendarEvent,
} from './EventDemo';

function useEventStyles() {
  const { colors: c, spacing: s, borderRadius: r } = useTheme();
  return {
    row: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: s[3],
    },
    card: {
      gap: s[3],
      padding: s[4],
      borderRadius: r['2xl'],
      backgroundColor: c.surface.primary,
      borderWidth: s.px,
      borderColor: c.border.primary,
    },
    art: { width: '100%' as const, aspectRatio: 1.9, borderRadius: r.xl },
    accent: { color: c.primary[800] },
    action: {
      backgroundColor: c.primary[800],
      borderRadius: r.full,
      minHeight: s[12],
    },
    control: {
      minWidth: s[11],
      minHeight: s[11],
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
  };
}

function EventRow({
  event,
  onPress,
  shortcut = false,
}: {
  event: CalendarEvent;
  onPress: () => void;
  shortcut?: boolean;
}) {
  const { bookings } = useEventDemo();
  const { colors: c, spacing: s, borderRadius: r } = useTheme();
  const styles = useEventStyles();
  const booked = bookings[event.id];
  const caption = shortcut
    ? 'Show tickets'
    : booked
      ? tickets(booked) + ' booked'
      : maxTickets(event)
        ? 'Free'
        : 'Sold out';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.card,
        styles.row,
        shortcut && { backgroundColor: c.primary[50] },
      ]}
    >
      <Image
        source={event.artwork}
        style={{ width: s[16], height: s[20], borderRadius: r.lg }}
      />
      <View style={{ flex: 1, gap: s[1] }}>
        <Text weight="bold">{event.title}</Text>
        <Text variant="bodySmall" color="secondary">
          {event.date} · {event.time}
        </Text>
        {!shortcut && (
          <Text variant="bodySmall" color="secondary">
            {event.venue}
          </Text>
        )}
        <Text variant="bodySmall" weight="bold" style={styles.accent}>
          {caption}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={s[5]} color={c.text.primary} />
    </Pressable>
  );
}

export function NextEventShortcut() {
  const { source, booked, showTickets } = useEventDemo();
  const router = useRouter();
  const { spacing: s } = useTheme();
  const next = booked.find((event) => !event.started);
  if (!next || source?.unavailable) return null;
  return (
    <View style={{ gap: s[2], marginTop: s[4], marginHorizontal: s[5] }}>
      <Text variant="h5" weight="bold">
        {source ? 'Your next event' : 'Your next event · Demo'}
      </Text>
      <EventRow
        shortcut
        event={next}
        onPress={() => {
          showTickets(next);
          router.navigate('/(tabs)/events');
        }}
      />
    </View>
  );
}

function Details({ event }: { event: CalendarEvent }) {
  const { source, error, bookings, showTickets, reserve, navigate } =
    useEventDemo();
  const [requested, change] = useState(1);
  const { colors: c, spacing: s } = useTheme();
  const styles = useEventStyles();
  const max = maxTickets(event);
  const quantity = Math.min(requested, max);
  return (
    <View style={{ gap: s[4] }}>
      <Button
        title="Back to events"
        disabled={source?.saving}
        variant="ghost"
        onPress={() => navigate({ page: 'upcoming' })}
        textStyle={styles.accent}
      />
      <Image source={event.artwork} style={styles.art} />
      <Text variant="h4" weight="black">
        {event.title}
      </Text>
      <Text weight="bold">
        {event.date} · {event.time}
      </Text>
      <Text>{event.venue}</Text>
      {event.host && <Text weight="bold">Hosted by {event.host}</Text>}
      <Text color="secondary">{event.description}</Text>
      {error && <Text accessibilityRole="alert">{error}</Text>}
      {!max && !bookings[event.id] ? (
        <Text weight="bold">Sold out</Text>
      ) : bookings[event.id] ? (
        <Button
          title="Show tickets"
          style={styles.action}
          textStyle={{ color: c.text.inverse }}
          onPress={() => showTickets(event)}
        />
      ) : (
        <View style={styles.card}>
          <View style={styles.row}>
            <Text weight="bold" style={{ flex: 1 }}>
              Free entry
            </Text>
            <Pressable
              accessibilityLabel="Remove one ticket"
              accessibilityRole="button"
              disabled={source?.saving || quantity <= 1}
              style={styles.control}
              onPress={() => change(Math.max(1, quantity - 1))}
            >
              <Ionicons
                name="remove-circle-outline"
                size={s[7]}
                color={quantity <= 1 ? c.text.disabled : c.primary[800]}
              />
            </Pressable>
            <Text weight="bold" accessibilityLiveRegion="polite">
              {quantity}
            </Text>
            <Pressable
              accessibilityLabel="Add one ticket"
              accessibilityRole="button"
              disabled={source?.saving || quantity >= max}
              style={styles.control}
              onPress={() => change(Math.min(max, quantity + 1))}
            >
              <Ionicons
                name="add-circle-outline"
                size={s[7]}
                color={quantity >= max ? c.text.disabled : c.primary[800]}
              />
            </Pressable>
          </View>
          <Text variant="bodySmall" color="secondary">
            {source
              ? `${event.remaining} available. One booking of up to ${tickets(max)} per account. By reserving, you confirm you’re 18 or over.`
              : `Up to ${max} demo tickets. No booking or email will be sent.`}
          </Text>
          <Button
            title={'Reserve ' + tickets(quantity)}
            loading={source?.saving}
            style={styles.action}
            textStyle={{ color: c.text.inverse }}
            onPress={() => reserve(event, quantity)}
          />
        </View>
      )}
    </View>
  );
}

function Wallet() {
  const { source, booked, bookings, screen, showTickets, reset, navigate } =
    useEventDemo();
  const { spacing: s, colors: c } = useTheme();
  const styles = useEventStyles();
  if (screen.page !== 'wallet') return null;
  const event = booked.find((item) => item.id === screen.id) ?? booked[0];
  if (!event)
    return (
      <View style={styles.card}>
        <Text weight="bold">No tickets yet</Text>
        <Text>
          {source
            ? 'Your published event tickets will appear here.'
            : 'Reserve a free place to try the ticket wallet.'}
        </Text>
        <Button
          title="Browse events"
          onPress={() => navigate({ page: 'upcoming' })}
          style={styles.action}
          textStyle={{ color: c.text.inverse }}
        />
      </View>
    );
  const total = bookings[event.id];
  const index = event.id === screen.id ? Math.min(screen.index, total - 1) : 0;
  const code = event.codes[index];
  return (
    <>
      <View style={styles.card}>
        <Image source={event.artwork} style={styles.art} />
        <Text variant="h5" weight="bold">
          {event.title}
        </Text>
        <Text>
          {event.date} · {event.time}
        </Text>
        <Text>{event.venue}</Text>
        {event.host && <Text>Hosted by {event.host}</Text>}
        {typeof code === 'string' ? (
          <TicketCode
            code={code}
            label={`Ticket QR code ${index + 1} for ${event.title}`}
          />
        ) : (
          <Image
            source={code}
            accessibilityLabel={`Demo QR code ${index + 1} for ${event.title}`}
            accessible
            resizeMode="contain"
            style={{ width: '100%', height: s[48] }}
          />
        )}
        <Text align="center" variant="bodySmall" color="secondary">
          {source
            ? 'Keep this code private. Each ticket has its own code.'
            : 'Demo only · Not valid for entry'}
        </Text>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Pressable
            style={styles.control}
            disabled={index === 0}
            accessibilityLabel="Previous ticket"
            accessibilityRole="button"
            onPress={() => showTickets(event, index - 1)}
          >
            <Ionicons
              name="chevron-back"
              color={index === 0 ? c.text.disabled : c.primary[800]}
              size={s[6]}
            />
          </Pressable>
          <Text weight="bold" accessibilityLiveRegion="polite">
            Ticket {index + 1} of {total}
          </Text>
          <Pressable
            style={styles.control}
            disabled={index >= total - 1}
            accessibilityLabel="Next ticket"
            accessibilityRole="button"
            onPress={() => showTickets(event, index + 1)}
          >
            <Ionicons
              name="chevron-forward"
              color={index >= total - 1 ? c.text.disabled : c.primary[800]}
              size={s[6]}
            />
          </Pressable>
        </View>
      </View>
      {booked
        .filter((item) => item.id !== event.id)
        .map((item) => (
          <EventRow
            key={item.id}
            event={item}
            onPress={() => showTickets(item)}
          />
        ))}
      {!source && (
        <Button
          title="Reset demo bookings"
          variant="ghost"
          textStyle={styles.accent}
          onPress={reset}
        />
      )}
    </>
  );
}

export function EventPreview() {
  const { spacing: s, colors: c, borderRadius: r } = useTheme();
  const { source, events, screen, navigate, showTickets } = useEventDemo();
  const selectedEvent =
    screen.page === 'details'
      ? events.find((event) => event.id === screen.id)
      : null;
  const upcoming = events.filter((event) => !event.started);
  const bar = useBottomTabBarHeight();
  const styles = useEventStyles();
  return (
    <ScrollView
      key={screen.page}
      style={{ backgroundColor: c.background.primary }}
      contentContainerStyle={{
        padding: s[4],
        gap: s[4],
        paddingBottom: bar + s[6],
      }}
    >
      <Text variant="bodySmall" color="secondary" align="center">
        {source
          ? 'Church events · Development'
          : 'Riverbank Church · Demo events'}
      </Text>
      {source && (
        <Button
          variant="ghost"
          title={source.refreshing ? 'Refreshing…' : 'Refresh events'}
          disabled={source.loading || source.refreshing || source.saving}
          onPress={source.refresh}
          textStyle={styles.accent}
        />
      )}
      {source?.loading ? (
        <Text>Loading events…</Text>
      ) : source?.unavailable ? (
        <Text accessibilityRole="alert">
          We couldn’t load events. Check your connection and refresh. This
          preview needs a database with event bookings enabled.
        </Text>
      ) : screen.page === 'details' ? (
        selectedEvent ? (
          <Details key={selectedEvent.id} event={selectedEvent} />
        ) : (
          <View style={styles.card}>
            <Text>This event is no longer available.</Text>
            <Button
              title="Back to events"
              onPress={() => navigate({ page: 'upcoming' })}
            />
          </View>
        )
      ) : (
        <>
          <View
            style={[
              styles.row,
              {
                borderRadius: r.full,
                backgroundColor: c.surface.secondary,
                padding: s[1],
              },
            ]}
          >
            {(['upcoming', 'wallet'] as const).map((page) => {
              const selected = screen.page === page;
              return (
                <Pressable
                  key={page}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  style={[
                    styles.control,
                    { flex: 1, borderRadius: r.full },
                    selected && { backgroundColor: c.primary[50] },
                  ]}
                  onPress={() =>
                    page === 'wallet' ? showTickets() : navigate({ page })
                  }
                >
                  <Text
                    weight="bold"
                    style={selected ? styles.accent : undefined}
                  >
                    {page === 'wallet' ? 'My tickets' : 'Upcoming'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {screen.page === 'wallet' ? (
            <Wallet />
          ) : !upcoming.length ? (
            <Text>No upcoming events at your church yet.</Text>
          ) : (
            upcoming.map((event) => (
              <EventRow
                key={event.id}
                event={event}
                onPress={() => navigate({ page: 'details', id: event.id })}
              />
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}
