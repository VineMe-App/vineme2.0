// Core request handler for create-referred-user Edge Function.
// Kept free of remote Deno/ESM imports so it can be unit tested under both Node and Deno.

export interface CreateReferredUserPayload {
  email: string;
  phone?: string;
  firstName?: string;
  lastName?: string;
  note?: string;
  referrerId?: string;
  groupId?: string;
  isExistingMember?: boolean;
}

export interface CreateReferredUserDeps {
  createClient: (url: string, key: string, options?: any) => any;
  getEnv: (key: string) => string | undefined;
}

export function buildFullName(firstName?: string, lastName?: string): string {
  if (firstName && lastName) return `${firstName.trim()} ${lastName.trim()}`;
  return firstName?.trim() || '';
}

export function normalizePhone(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^0-9+]/g, '');
  if (!digits) return null;

  const cleaned = digits.startsWith('+')
    ? `+${digits.slice(1).replace(/[^0-9]/g, '')}`
    : digits.replace(/[^0-9]/g, '');

  if (!cleaned.length) return null;

  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

export async function handleCreateReferredUser(
  req: Request,
  deps: CreateReferredUserDeps
): Promise<Response> {
  try {
    if (req.method !== 'POST') {
      return new Response(
        JSON.stringify({ ok: false, error: 'Method Not Allowed' }),
        { status: 200 }
      );
    }

    // Create Supabase client with user's session for authentication
    const authHeader = req.headers.get('authorization') || '';
    const supabaseUrl = deps.getEnv('SUPABASE_URL')!;
    const supabaseAnonKey = deps.getEnv('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = deps.getEnv('SUPABASE_SERVICE_ROLE_KEY')!;

    // Create client to verify user session
    const userClient = deps.createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: { Authorization: authHeader },
      },
    });

    // Parse payload first to get referrerId
    const payload = (await req.json()) as CreateReferredUserPayload;
    const isExistingMember = Boolean(payload?.isExistingMember);

    if (!payload?.email || typeof payload.email !== 'string') {
      return new Response(
        JSON.stringify({ ok: false, error: 'Email is required' }),
        { status: 200 }
      );
    }

    if (!payload.referrerId) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Referrer ID is required' }),
        { status: 200 }
      );
    }

    // Verify the user is authenticated
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'Unauthorized - authentication required',
        }),
        { status: 401 }
      );
    }

    // Ensure the authenticated user is the referrer
    if (user.id !== payload.referrerId) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'Unauthorized - referrer ID mismatch',
        }),
        { status: 403 }
      );
    }

    // Create service role client for admin operations
    const supabase = deps.createClient(supabaseUrl, supabaseServiceKey);

    // Get referrer's church info first
    const { data: referrerData, error: referrerError } = await supabase
      .from('users')
      .select('church_id, service_id')
      .eq('id', payload.referrerId)
      .single();

    if (referrerError) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: `Referrer not found: ${referrerError.message}`,
        }),
        { status: 200 }
      );
    }

    const churchId = referrerData.church_id;
    const serviceId = referrerData.service_id;

    // Enforce church scoping for group referrals before looking up/creating users or referrals
    if (payload.groupId) {
      if (!churchId) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: 'Forbidden - group does not belong to your church',
          }),
          { status: 403 }
        );
      }

      const { data: groupData, error: groupError } = await supabase
        .from('groups')
        .select('id, church_id')
        .eq('id', payload.groupId)
        .maybeSingle();

      if (
        groupError ||
        !groupData ||
        !groupData.church_id ||
        groupData.church_id !== churchId
      ) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: 'Forbidden - group does not belong to your church',
          }),
          { status: 403 }
        );
      }
    }

    // Check if user already exists by email (preferred) or phone via service-role SQL RPC
    let existingUserId: string | null = null;
    try {
      const { data: matchedUserId, error: lookupError } = await supabase.rpc(
        'find_auth_user_for_referral',
        {
          p_email: payload.email,
          p_phone: payload.phone ?? null,
        }
      );

      if (lookupError) {
        console.log(
          'Error finding existing user via RPC:',
          lookupError.message
        );
      } else if (typeof matchedUserId === 'string' && matchedUserId.length > 0) {
        existingUserId = matchedUserId;
      }
    } catch (e) {
      console.log('Error finding existing user via RPC:', e);
      // Continue without existing user check
    }

    let userId: string;
    let createdAuthUser = false;

    if (existingUserId) {
      // User already exists - reuse them without modifying auth credentials
      userId = existingUserId;
      console.log('Reusing existing user');

      // Only send verification email to an existing unverified email already on the account.
      // Never link or send verification to caller-supplied emails on existing accounts.
      try {
        const { data: existingAuthUser } =
          await supabase.auth.admin.getUserById(userId);
        if (existingAuthUser?.user) {
          const emailToUse = existingAuthUser.user.email;

          if (emailToUse && !existingAuthUser.user.email_confirmed_at) {
            const redirectUrl = `https://vineme.app/auth/verify-email?redirect=/profile/communication&email=${encodeURIComponent(emailToUse)}`;
            const { error: resendError } = await supabase.auth.resend({
              type: 'signup',
              email: emailToUse,
              options: {
                emailRedirectTo: redirectUrl,
              },
            });

            if (resendError) {
              console.log(
                'Failed to send verification email to existing user:',
                resendError.message
              );
            } else {
              console.log(
                'Sent verification email to existing unverified user'
              );
            }
          } else if (emailToUse && existingAuthUser.user.email_confirmed_at) {
            console.log(
              'Existing user already has a verified email - skipping verification email'
            );
          } else {
            console.log(
              'Existing user has no email on account - skipping verification email'
            );
          }
        }
      } catch (e) {
        console.log('Error checking/sending email to existing user:', e);
        // Non-fatal error - continue
      }
    } else {
      // Invite new user via Supabase's built-in invitation system
      const normalizedPhone = normalizePhone(payload.phone);
      // Use the HTTPS redirect URL for email verification; new referred users enter onboarding
      const redirectUrl = `https://vineme.app/auth/verify-email?redirect=/onboarding&email=${encodeURIComponent(payload.email)}`;
      const { data: authData, error: inviteError } =
        await supabase.auth.admin.inviteUserByEmail(payload.email, {
          data: {
            name: buildFullName(payload.firstName, payload.lastName),
            phone: normalizedPhone || payload.phone || '',
            referred: true,
            referrer_id: payload.referrerId,
            church_id: churchId,
            service_id: serviceId,
          },
          redirectTo: redirectUrl,
        });

      if (inviteError) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: `Failed to invite user: ${inviteError.message}`,
          }),
          { status: 200 }
        );
      }

      if (!authData?.user) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: 'User invitation returned no user data',
          }),
          { status: 200 }
        );
      }

      userId = authData.user.id;
      createdAuthUser = true;
      console.log('Invited new user');

      // Update the user to set the phone field for proper phone authentication
      if (normalizedPhone) {
        const { error: phoneUpdateError } =
          await supabase.auth.admin.updateUserById(userId, {
            phone: normalizedPhone,
          });

        if (phoneUpdateError) {
          console.log('Failed to update user phone:', phoneUpdateError.message);
          // Non-fatal error - continue without phone update
        } else {
          console.log('Updated user phone number for authentication');
        }
      }

      // Send verification email explicitly to ensure it's sent
      // inviteUserByEmail should send an email, but we'll also send a verification email
      // to ensure the user receives it with the correct redirect URL
      try {
        const { error: resendError } = await supabase.auth.admin.generateLink({
          type: 'signup',
          email: payload.email,
          options: {
            redirectTo: redirectUrl,
          },
        });

        if (resendError) {
          console.log(
            'Failed to send verification email:',
            resendError.message
          );
          // Non-fatal error - inviteUserByEmail should have sent an email already
        } else {
          console.log('Sent verification email to new user');
        }
      } catch (e) {
        console.log('Error sending verification email:', e);
        // Non-fatal error - inviteUserByEmail should have sent an email already
      }
    }

    // Check if user profile already exists
    const { data: existingProfile } = await supabase
      .from('users')
      .select('id, first_name, last_name, church_id, service_id')
      .eq('id', userId)
      .single();

    if (!existingProfile) {
      // Create user profile for newly created account (or auth user without a profile)
      const { error: profileError } = await supabase.from('users').insert({
        id: userId,
        first_name: payload.firstName || null,
        last_name: payload.lastName || null,
        newcomer: !isExistingMember,
        onboarding_complete: false,
        roles: ['user'],
        church_id: churchId,
        service_id: serviceId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      if (profileError) {
        if (createdAuthUser) {
          await supabase.auth.admin.deleteUser(userId);
        }
        return new Response(
          JSON.stringify({
            ok: false,
            error: `Failed to create user profile: ${profileError.message}`,
          }),
          { status: 200 }
        );
      }
      console.log('Created new user profile');

      // Create default privacy settings for the new user
      const { error: privacyError } = await supabase
        .from('contact_privacy_settings')
        .upsert(
          {
            user_id: userId,
            allow_email_sharing: true,
            allow_phone_sharing: true,
            allow_contact_by_leaders: true,
          },
          {
            onConflict: 'user_id',
            ignoreDuplicates: false,
          }
        );

      if (privacyError) {
        console.log('Failed to create privacy settings:', privacyError.message);
        // Non-fatal error - continue without privacy settings
      } else {
        console.log('Created default privacy settings');
      }
    }

    // Check if referral already exists before attempting to create
    // Check if ANY referrer has already referred this user to this group
    let referralQuery = supabase
      .from('referrals')
      .select('id, referred_by_user_id')
      .eq('referred_user_id', userId);

    if (payload.groupId) {
      referralQuery = referralQuery.eq('group_id', payload.groupId);
    } else {
      referralQuery = referralQuery.is('group_id', null);
    }

    const { data: existingReferral } = await referralQuery.maybeSingle();

    if (existingReferral) {
      // Check if it's the same referrer (exact duplicate)
      if (existingReferral.referred_by_user_id === payload.referrerId) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: 'DUPLICATE_REFERRAL',
            errorCode: 'DUPLICATE_REFERRAL',
            message:
              'This person has already been referred to this group by you.',
          }),
          { status: 200 }
        );
      } else {
        // Different referrer, but user already referred to this group
        return new Response(
          JSON.stringify({
            ok: false,
            error: 'DUPLICATE_REFERRAL',
            errorCode: 'DUPLICATE_REFERRAL',
            message:
              'This person has already been referred to this group by someone else.',
          }),
          { status: 200 }
        );
      }
    }

    // Create referral record
    const { data: referralRow, error: referralError } = await supabase
      .from('referrals')
      .insert({
        group_id: payload.groupId || null,
        referred_by_user_id: payload.referrerId,
        referred_user_id: userId,
        church_id: churchId,
        note: payload.note || null,
      })
      .select('id')
      .single();

    if (referralError) {
      // Check if it's a unique constraint violation (duplicate referral)
      if (
        referralError.message?.includes('duplicate') ||
        referralError.message?.includes('unique') ||
        referralError.code === '23505' // PostgreSQL unique violation error code
      ) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: 'DUPLICATE_REFERRAL',
            errorCode: 'DUPLICATE_REFERRAL',
            message:
              'This person has already been referred to this group by you.',
          }),
          { status: 200 }
        );
      }

      return new Response(
        JSON.stringify({
          ok: false,
          error: `Failed to create referral: ${referralError.message}`,
        }),
        { status: 200 }
      );
    }

    // Create group membership if groupId provided
    let membershipCreated = false;
    if (payload.groupId && referralRow?.id) {
      // Check if user is already a member of this group
      const { data: existingMembership } = await supabase
        .from('group_memberships')
        .select('id')
        .eq('group_id', payload.groupId)
        .eq('user_id', userId)
        .single();

      if (!existingMembership) {
        // Create new group membership
        const { error: memError } = await supabase
          .from('group_memberships')
          .insert({
            group_id: payload.groupId,
            user_id: userId,
            role: 'member',
            status: 'pending',
            referral_id: referralRow.id,
            journey_status: null, // Leave as null as requested
          });

        if (!memError) {
          membershipCreated = true;
          console.log('Created new group membership');
        } else {
          console.log('Failed to create group membership:', memError.message);
        }
      } else {
        console.log('User already a member of this group');
      }
    }

    if (payload.groupId && membershipCreated) {
      try {
        const [groupRes, referredRes, referrerRes, leadersRes] =
          await Promise.all([
            supabase
              .from('groups')
              .select('title')
              .eq('id', payload.groupId)
              .single(),
            supabase
              .from('users')
              .select('first_name, last_name')
              .eq('id', userId)
              .single(),
            supabase
              .from('users')
              .select('first_name, last_name')
              .eq('id', payload.referrerId)
              .single(),
            supabase
              .from('group_memberships')
              .select('user_id')
              .eq('group_id', payload.groupId)
              .eq('role', 'leader')
              .eq('status', 'active'),
          ]);

        const groupTitle = groupRes.data?.title || 'a group';
        const referredName =
          buildFullName(
            referredRes.data?.first_name,
            referredRes.data?.last_name
          ) ||
          payload.firstName ||
          payload.email.split('@')[0] ||
          'A member';
        const referrerName =
          buildFullName(
            referrerRes.data?.first_name,
            referrerRes.data?.last_name
          ) || 'Someone';

        const leaderIds = (leadersRes.data || [])
          .map((leader: { user_id?: string }) => leader.user_id)
          .filter((id: string | undefined): id is string => Boolean(id));

        if (leaderIds.length > 0) {
          const { data: leaderSettings } = await supabase
            .from('user_notification_settings')
            .select('user_id, join_requests')
            .in('user_id', leaderIds);
          const disabledLeaderIds = new Set(
            (leaderSettings || [])
              .filter(
                (setting: { join_requests?: boolean }) =>
                  setting.join_requests === false
              )
              .map((setting: { user_id: string }) => setting.user_id)
          );

          const recipients = leaderIds.filter(
            (leaderId: string) => !disabledLeaderIds.has(leaderId)
          );

          const now = new Date().toISOString();
          const notifications = recipients.map((leaderId: string) => ({
            user_id: leaderId,
            type: 'referral_received',
            title: 'New Referral',
            body: `${referredName} has been referred to your group by ${referrerName}`,
            data: {
              groupId: payload.groupId,
              groupTitle,
              referredUserId: userId,
              referredUserName: referredName,
              referrerId: payload.referrerId,
              referrerName,
            },
            action_url: `/group-management/${payload.groupId}?tab=requests`,
            expires_at: null,
            read: false,
            created_at: now,
            updated_at: now,
          }));

          if (notifications.length > 0) {
            const { error: notificationError } = await supabase
              .from('notifications')
              .insert(notifications);

            if (notificationError) {
              throw notificationError;
            }
          }

          console.log(
            `Referral notifications sent to ${recipients.length} leaders`
          );
        }
      } catch (notifyError) {
        console.log(
          'Failed to trigger referral received notifications:',
          notifyError
        );
      }
    }

    // If no specific group was selected, mark newly created users as needing help
    if (!payload.groupId && createdAuthUser) {
      await supabase
        .from('users')
        .update({
          cannot_find_group: true,
          cannot_find_group_requested_at: new Date().toISOString(),
        })
        .eq('id', userId);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        referralId: referralRow?.id,
        referralCreated: Boolean(referralRow?.id),
        membershipCreated,
        // Deprecated: app builds released before this change treat a response
        // without userId as "Failed to create user account". Keep it until the
        // minimum supported app version uses ok + referralId, then remove it.
        // reusedExistingUser stays removed, so callers can't tell new and
        // existing accounts apart.
        userId,
      }),
      { status: 200 }
    );
  } catch (e) {
    console.error('create-referred-user failed', e);
    return new Response(
      JSON.stringify({ ok: false, error: 'Internal server error' }),
      {
        status: 200,
      }
    );
  }
}
