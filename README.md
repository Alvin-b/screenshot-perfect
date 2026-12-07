# KoraPay Device Financing

KoraPay is an operations console for PAYGo loans, repayments, staff access, and managed-device enrollment, using Lovable Cloud for staff sign-in and records.

## Current release boundary

- Signed-out visitors see clearly labeled sample records; no existing customer or staff records were migrated.
- New staff stay pending until an administrator grants access after email verification.
- Android leases are enforced locally by the DPC on compatible, company-managed phones. Dashboard lock actions are test-only.
- The included APK is debug-signed and for testing only; it does not resist every OEM reflash path.
- iPhone MDM (Apple Business Manager, MDM provider, APNs) is not connected; iPhone locking needs connectivity.
- M-Pesa settlement and SMS delivery are not connected.

## Development

```sh
bun install
bun run dev
bunx vitest run src/lib/paygo/rules.test.ts
```

## Android test agent

Source is in `android-device-agent/` (JDK 17, Android SDK 34): `./gradlew :app:assembleDebug`. Production needs the owner's signing key, an updated checksum, and real-handset tests.
