"use client";

import { usePageLoader } from "@/components/dashboard/DashboardLoader";
import { PersonAvatar } from "@/components/dashboard/PersonAvatar";
import { PencilIcon } from "lucide-react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import {
  fetchProfile,
  dashboardOptions,
  useDashboardQuery,
} from "@/lib/dashboard/use-dashboard-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAdmin } from "@/lib/dashboard/admin-context";
import { DashboardPage } from "@/components/dashboard/DashboardPage";
import { AnalyticsSettingsLink } from "@/components/analytics/AnalyticsSettingsLink";
import {
  isAnalyticsConfigured,
  resetAnalyticsUser,
} from "@/lib/analytics/client";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const BIO_MAX_LENGTH = 500;

type ProfileRow = { bio: string | null; created_at: string };

export default function ProfilePage() {
  const admin = useAdmin();
  const { supabase, userId, fullName, avatarUrl, churchName, serviceName } =
    admin;
  const client = useQueryClient();
  const query = useDashboardQuery(fetchProfile);
  const bioLoader = usePageLoader(
    query.status === "loading",
    "Loading bio",
    true,
  );
  const profile = query.data;
  const loadFailed = query.status === "error";
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [draft, setDraft] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const startEditing = () => {
    setDraft(profile?.bio ?? "");
    setSaveFailed(false);
    setIsEditingBio(true);
  };

  const saveBio = async () => {
    setIsSaving(true);
    setSaveFailed(false);
    const bio = draft.trim();
    const { error } = await supabase
      .from("users")
      .update({ bio: bio || null })
      .eq("id", userId);
    setIsSaving(false);

    if (error) {
      setSaveFailed(true);
      return;
    }
    const { queryKey } = dashboardOptions(admin, fetchProfile);
    await client.cancelQueries({ queryKey });
    client.setQueryData<ProfileRow>(queryKey, (current) =>
      current ? { ...current, bio: bio || null } : current,
    );
    setIsEditingBio(false);
  };

  const handleSignOut = async () => {
    resetAnalyticsUser();
    await supabase.auth.signOut();
    window.location.href = "/login";
  };

  const memberSince = profile
    ? new Date(profile.created_at).toLocaleDateString("en-GB")
    : null;

  const rows: { label: string; value: React.ReactNode }[] = [
    { label: "Church", value: churchName ?? "-" },
    { label: "Service", value: serviceName ?? "-" },
    { label: "Member since", value: memberSince ?? (loadFailed ? "-" : "...") },
    {
      label: "Communication & security",
      value: (
        <Link
          href="/dashboard/settings"
          className="text-primary underline underline-offset-4 hover:text-foreground"
        >
          Settings
        </Link>
      ),
    },
    ...(isAnalyticsConfigured
      ? [
          {
            label: "Usage data",
            value: (
              <AnalyticsSettingsLink className="text-primary underline underline-offset-4 hover:text-foreground" />
            ),
          },
        ]
      : []),
  ];

  return (
    <DashboardPage>
      <div className="mx-auto max-w-xl">
        <h1 className="font-heading text-3xl font-bold sm:text-4xl">Profile</h1>

        <div className="mt-8 flex flex-col items-center text-center">
          <PersonAvatar
            personId={userId}
            name={fullName}
            src={avatarUrl}
            className="size-28"
            fallbackClassName="font-heading text-4xl font-bold"
            enlargeable
          />
          <h2 className="mt-5 font-heading text-2xl font-bold sm:text-3xl">
            {fullName}
          </h2>
        </div>

        <div className="mt-8">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-medium text-foreground">Bio</h3>
            {!isEditingBio ? (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Edit bio"
                onClick={startEditing}
                disabled={!profile}
              >
                <PencilIcon />
              </Button>
            ) : null}
          </div>

          {isEditingBio ? (
            <div className="mt-2 space-y-3">
              <Textarea
                aria-label="Bio"
                value={draft}
                maxLength={BIO_MAX_LENGTH}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Tell people a little about yourself"
              />
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground text-xs">
                  {draft.length}/{BIO_MAX_LENGTH}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setIsEditingBio(false)}
                    disabled={isSaving}
                  >
                    Cancel
                  </Button>
                  <Button onClick={saveBio} loading={isSaving}>
                    Save
                  </Button>
                </div>
              </div>
              {saveFailed ? (
                <Alert variant="error">
                  <AlertTitle>We could not save your bio</AlertTitle>
                  <AlertDescription>Try again.</AlertDescription>
                </Alert>
              ) : null}
            </div>
          ) : (
            <p className="mt-2 text-muted-foreground">
              {bioLoader ??
                (loadFailed
                  ? "We could not load your bio."
                  : profile
                    ? profile.bio || "You have not added a bio yet."
                    : null)}
            </p>
          )}
        </div>

        <dl className="mt-8 divide-y border-y">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex flex-wrap items-center justify-between gap-2 py-4"
            >
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="font-medium text-foreground">{row.value}</dd>
            </div>
          ))}
        </dl>

        <Button
          variant="secondary"
          size="xl"
          className="mt-8 w-full"
          onClick={handleSignOut}
        >
          Sign out
        </Button>
      </div>
    </DashboardPage>
  );
}
