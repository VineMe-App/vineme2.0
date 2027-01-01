import { NextResponse } from "next/server";

const SHA256_FINGERPRINT_REGEX = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/i;
const DEFAULT_ANDROID_PACKAGE = "com.pilotlight.vineme";

/**
 * Serves Android Digital Asset Links (`/.well-known/assetlinks.json`) with
 * real signing certificate SHA-256 fingerprints from environment configuration
 * instead of a hardcoded placeholder.
 */
export function GET() {
  const rawFingerprints =
    process.env.ANDROID_ASSETLINKS_SHA256_FINGERPRINTS ?? "";
  const packageName =
    process.env.ANDROID_APP_PACKAGE_NAME?.trim() || DEFAULT_ANDROID_PACKAGE;

  const fingerprints = rawFingerprints
    .split(",")
    .map((entry) => entry.trim().toUpperCase())
    .filter((entry) => SHA256_FINGERPRINT_REGEX.test(entry));

  const payload =
    fingerprints.length > 0
      ? [
          {
            relation: ["delegate_permission/common.handle_all_urls"],
            target: {
              namespace: "android_app",
              package_name: packageName,
              sha256_cert_fingerprints: fingerprints,
            },
          },
        ]
      : [];

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=300",
    },
  });
}
