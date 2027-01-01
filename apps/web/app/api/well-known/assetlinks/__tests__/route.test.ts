import { afterEach, describe, expect, it } from "vitest";
import { GET } from "../route";

const SAMPLE_FINGERPRINT =
  "AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99";

describe("GET /api/well-known/assetlinks", () => {
  const originalFingerprints =
    process.env.ANDROID_ASSETLINKS_SHA256_FINGERPRINTS;
  const originalPackage = process.env.ANDROID_APP_PACKAGE_NAME;

  afterEach(() => {
    if (originalFingerprints === undefined) {
      delete process.env.ANDROID_ASSETLINKS_SHA256_FINGERPRINTS;
    } else {
      process.env.ANDROID_ASSETLINKS_SHA256_FINGERPRINTS = originalFingerprints;
    }

    if (originalPackage === undefined) {
      delete process.env.ANDROID_APP_PACKAGE_NAME;
    } else {
      process.env.ANDROID_APP_PACKAGE_NAME = originalPackage;
    }
  });

  it("returns an empty JSON array with application/json when no fingerprints are configured", async () => {
    delete process.env.ANDROID_ASSETLINKS_SHA256_FINGERPRINTS;

    const response = GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    const body = await response.json();
    expect(body).toEqual([]);
    expect(JSON.stringify(body)).not.toContain("SHA256_OF_SIGNING_CERT");
  });

  it("returns valid Digital Asset Links entries for configured SHA-256 fingerprints", async () => {
    process.env.ANDROID_ASSETLINKS_SHA256_FINGERPRINTS = `${SAMPLE_FINGERPRINT.toLowerCase()}, <SHA256_OF_SIGNING_CERT>, invalid`;

    const response = GET();
    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body).toEqual([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "com.pilotlight.vineme",
          sha256_cert_fingerprints: [SAMPLE_FINGERPRINT],
        },
      },
    ]);
  });
});
