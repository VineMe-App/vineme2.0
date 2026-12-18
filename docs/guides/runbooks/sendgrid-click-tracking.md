# Fixing SendGrid Click Tracking URLs

## Problem

When Supabase sends emails through SendGrid, links are wrapped in tracking URLs like:
```
https://url4209.vineme.app/ls/click?upn=...
```

These tracking URLs can cause issues because:
1. They add an extra redirect step
2. They may not preserve all query parameters correctly
3. They can break deep linking to the app

## Solution Options

### Option 1: Disable Click Tracking in Supabase (Recommended)

1. Go to **Supabase Dashboard** → **Project Settings** → **Auth** → **Email Templates**
2. Find the email template being used (e.g., "Confirm signup")
3. Look for **Click Tracking** or **Link Tracking** settings
4. **Disable click tracking** for verification emails
5. This will make Supabase send direct links without SendGrid tracking

**Note:** You may need to check if this setting exists in your Supabase plan. Some plans may not allow disabling tracking.

### Option 2: Configure SendGrid Directly

If you have access to SendGrid settings:

1. Go to **SendGrid Dashboard** → **Settings** → **Tracking**
2. Disable **Click Tracking** for transactional emails
3. Or create a specific template that doesn't use click tracking

### Option 3: Why Client-Side `upn` Unwrapping Is Not Used

`apps/web/public/auth/verify-email.html` intentionally does **not** decode or follow `upn`/`redirect`/`url` tracking parameters client-side, because redirecting to arbitrary URLs from query or hash parameters creates open-redirect and XSS risks. Use Option 1 or Option 2 to disable click tracking for verification emails.

## Testing

After making changes:

1. Send a test verification email
2. Check the email link - it should go directly to `https://vineme.app/verify-email?access_token=...` (with click tracking disabled)
3. The link should open the VineMe app with all parameters preserved

## Current Implementation

The `apps/web/public/auth/verify-email.html` page:
- Extracts Supabase verification query and hash parameters (`access_token`, `refresh_token`, `email`, `type`, and validated relative `redirect` paths)
- Redirects to the app via deep link: `vineme://auth/verify-email?access_token=...&refresh_token=...`

## Additional Notes

- SendGrid tracking URLs are used for analytics but aren't necessary for email verification
- Disabling tracking may reduce analytics but improves reliability
- The redirect page will work either way, but direct links are faster and more reliable


