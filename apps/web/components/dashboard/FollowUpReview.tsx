"use client";

import { useCallback, useEffect, useState } from "react";
import { FollowUpSheet } from "@/components/dashboard/FollowUpSheet";
import { useAdmin } from "@/lib/dashboard/admin-context";
import { fetchContactPhone, fetchFollowUpById } from "@/lib/dashboard/queries";
import type { FollowUp } from "@/lib/dashboard/types";
import { useRefreshDashboard } from "@/lib/dashboard/use-dashboard-query";

/**
 * Opens the follow-up drawer for one pending request, from anywhere (for
 * example the member drawer). Loads it the same way the Follow-ups page does.
 */
export function FollowUpReview({
  requestId,
  onClose,
  onSaved,
  onOpenPerson = onClose,
}: {
  /** The pending request to show, or null when closed. */
  requestId: string | null;
  onClose: () => void;
  /** Something saved, so anything loaded outside the dashboard's queries is old. */
  onSaved?: () => void;
  /**
   * What the person's name does. By default it goes back to the member drawer
   * this was opened from.
   */
  onOpenPerson?: (userId: string) => void;
}) {
  const admin = useAdmin();
  const [person, setPerson] = useState<FollowUp | null>(null);

  useEffect(() => {
    if (!requestId) return;
    let isMounted = true;

    fetchFollowUpById(admin, requestId)
      .then(async (found) => {
        if (!found) return null;
        // Phone numbers are private, so look one up only when the drawer opens.
        const phone = await fetchContactPhone(admin, found.userId).catch(
          () => "",
        );
        return { ...found, phone, phoneLookedUp: true };
      })
      .catch(() => null)
      .then((found) => {
        if (!isMounted) return;
        if (found) setPerson(found);
        else onClose();
      });

    return () => {
      isMounted = false;
      setPerson(null);
    };
  }, [admin, requestId, onClose]);

  const refreshDashboard = useRefreshDashboard();
  const handleRefresh = useCallback(async () => {
    if (!requestId) return;
    onSaved?.();
    const [found] = await Promise.all([
      fetchFollowUpById(admin, requestId).catch(() => null),
      refreshDashboard(),
    ]);
    // Null once they've been added or archived. The phone number doesn't change.
    if (!found) return;
    setPerson((current) =>
      current?.id === found.id
        ? { ...found, phone: current.phone, phoneLookedUp: true }
        : current,
    );
  }, [admin, requestId, onSaved, refreshDashboard]);

  return (
    <FollowUpSheet
      person={person}
      open={Boolean(requestId && person)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      onRefresh={handleRefresh}
      onResolved={onClose}
      onOpenPerson={onOpenPerson}
    />
  );
}
