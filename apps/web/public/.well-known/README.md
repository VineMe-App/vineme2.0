# Universal Link Verification Files

These files need to be hosted at your domain root under `/.well-known/`:

- `apple-app-site-association` - For iOS universal links
- `assetlinks.json` - For Android app links

## Important Notes

1. **Content-Type**: Both files must be served with `Content-Type: application/json`
2. **No redirects**: Files must be accessible directly (200 status) without redirects
3. **HTTPS only**: Must be served over HTTPS
4. **No file extension**: `apple-app-site-association` should not have a `.json` extension

## Setup Instructions

See `docs/guides/email-verification-hosting.md` for complete setup instructions.

## Android Certificate Fingerprint

`/.well-known/assetlinks.json` is served dynamically by `apps/web/app/api/well-known/assetlinks/route.ts` (via rewrite in `apps/web/next.config.ts`) so no placeholder fingerprint is committed in `public/`.

Set the `ANDROID_ASSETLINKS_SHA256_FINGERPRINTS` environment variable (comma-separated SHA-256 certificate fingerprints) in Vercel before releasing an Android build. Optionally set `ANDROID_APP_PACKAGE_NAME` (defaults to `com.pilotlight.vineme`).

To get the fingerprint:
- For EAS builds: Check Play Console or run `eas credentials`
- For local builds: Use `keytool -list -v -keystore <keystore>`


