# KoraPay Device Financing

KoraPay is an operations console for PAYGo loans, repayments, staff access, and managed-device enrollment, using Lovable Cloud for staff sign-in and records.

## Current release boundary

- Signed-out visitors see clearly labeled sample records; no existing customer or staff records were migrated.
- New staff stay pending until an administrator grants access after email verification.
- Android leases are enforced locally by the DPC on compatible, company-managed phones. Enrollment now binds the device record to serial number and IMEI when the managed database migration is applied. Dashboard lock actions remain test-only unless the reconciliation secret and enforcement flag are configured.
- The included APK is debug-signed and for testing only; it does not resist every OEM reflash path.
- Apple MDM check-in, connect polling, command acknowledgement, one-time mobileconfig generation, and APNs wake-up hooks are implemented behind configuration. Apple Business Manager supervised enrollment, identity certificates, APNs credentials, and provider registration are still operational prerequisites.
- Live M-Pesa/Daraja credentials and webhook deployment are not connected; the signed callback contract is implemented but remains configuration-gated. Provider adapters for Samsung Knox Guard, Android Zero-Touch, Transsion PAYGo, and IMEI blacklist services are also configuration-gated and require the vendor's endpoint, credentials, contract, and production testing.

## Provider-gated repayment dispatch

The Android agent exposes a lock-screen SMS action that silently sends a payment request through `SmsManager` to the configured shortcode and enforces a monotonic 60-second cooldown. It also accepts provider-issued offline unlock tokens over binary/data SMS port 8901, with an explicit `KPAY-UNLOCK:` text fallback; both paths use the device-bound HMAC lease token, sequence replay protection, and brute-force lockout. Replace `PAYMENT_SHORTCODE` in `LockScreenActivity.kt` before building a market-specific APK; the current value is a test placeholder. The production APK must be provisioned with the `SEND_SMS` and `RECEIVE_SMS` permissions under the applicable Android distribution and regulatory rules.

The server callback at `POST /api/public/mpesa/callback` accepts `{ "requestId": "...", "receipt": "...", "amountMinor": 10000 }`. It requires `MPESA_CALLBACK_SECRET` and an `X-Mpesa-Signature` HMAC-SHA256 hex digest over the exact request body. A verified callback posts the repayment through the existing service-role ledger function and queues an authenticated Android unlock command or Apple `DisableLostMode` command. `POST /api/internal/device-reconciliation` is the scheduler target for overdue lock generation; it is fail-closed until `PAYGO_RECONCILIATION_SECRET` and `PAYGO_ENFORCEMENT_ENABLED=true` are configured.

Apple endpoints are `POST /api/public/mdm/checkin`, `POST /api/public/mdm/connect`, and `GET /api/public/mdm/profile?deviceId=...&token=...`. The profile route requires an identity certificate, password, topic, and server URL. The database migration adds hardware identifiers, one-time Apple enrollment tokens, and a durable MDM command queue; apply it through the project's managed database workflow before enabling these routes.

## Development

```sh
bun install
bun run dev
bunx vitest run src/lib/paygo/rules.test.ts
```

## Android test agent

Source is in `android-device-agent/` (JDK 17, Android SDK 34): `./gradlew :app:assembleDebug`. Production needs the owner's signing key, an updated checksum, and real-handset tests.
