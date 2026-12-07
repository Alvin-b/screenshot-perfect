# KoraPay Android Device Guard

This is a test Device Policy Controller for **company-managed Android handsets**. Enrollment uses Android Setup Wizard QR provisioning and normally requires a factory-reset phone. Do not enroll a personal phone or a customer's device during testing.

## Test APK

The test package is served by the dashboard at `/downloads/korapay-device-guard-test.apk`. It is signed with the Android debug key and is not a production release. The repository has no production signing key, and the app's release-certificate pin still needs to be set in `app/src/main/java/com/korapay/paygo/dpc/TamperDetector.kt` before any field deployment.

The dashboard creates a short-lived, single-use enrollment QR that contains the app download address, a checksum, and a one-time enrollment token. The handset uses these credential-protected endpoints:

- `POST /api/public/dpc/enroll`
- `POST /api/public/dpc/{deviceId}/heartbeat`
- `GET /api/public/dpc/{deviceId}/commands`
- `POST /api/public/dpc/{deviceId}/commands/{commandId}/ack`

The public endpoints require the device's bearer credential. A route URL alone grants no device access. Device signing material is kept server-side in Lovable Cloud; no Firebase credentials are used.

## Build locally

Use JDK 17 and Android SDK platform/build tools 34, then run:

```text
./gradlew :app:assembleDebug
```

The resulting APK is `app/build/outputs/apk/debug/app-debug.apk`. Copy the exact APK to the dashboard's download path and update the server-side `DPC_APK_CHECKSUM` value to its URL-safe Base64 SHA-256 digest (without `=` padding). The download URL follows the active app address automatically.

## Safety and release limits

- Dashboard lock and unlock actions remain test-only; the dashboard never sends a live restriction.
- Offline lease enforcement is performed locally by the managed handset. A PIN is bound to the device's next lease sequence and limited to 90 days.
- Keep emergency dialing and a practical payment route available, then verify both on the actual test handset.
- Test Setup Wizard enrollment, reconnect, reboot, time rollback, lease expiry, token replay, and recovery on every supported device model.
- Before production, use a protected release-signing process, pin that release certificate in `TamperDetector.kt`, replace the debug APK, update its checksum, and obtain local legal and consumer-protection review.

This test build is not proof of compatibility with every Android version or OEM, and it does not make device restrictions factory-reset-proof.