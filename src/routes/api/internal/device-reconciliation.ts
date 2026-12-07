import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/internal/device-reconciliation")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const expected = process.env["PAYGO_RECONCILIATION_SECRET"];
        if (!expected || request.headers.get("x-reconciliation-secret") !== expected)
          return Response.json({ error: "Unauthorized." }, { status: 401 });
        if (process.env["PAYGO_ENFORCEMENT_ENABLED"] !== "true")
          return Response.json(
            { enabled: false, reason: "PAYGO_ENFORCEMENT_ENABLED is not true." },
            { status: 200 },
          );

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { signDpcCommand } = await import("@/lib/paygo/dpc.server");
        const { wakeAppleDevice } = await import("@/lib/paygo/platform-providers.server");
        const db = supabaseAdmin as any;
        const devices = await db
          .from("devices")
          .select(
            "id,platform,state,mode,auto_lock_enabled,paid_until,loan_id,owner_id,mdm_push_topic,apns_device_token",
          )
          .eq("auto_lock_enabled", true)
          .in("state", ["unlocked", "grace_warning"])
          .limit(500);
        if (devices.error)
          return Response.json({ error: "Device reconciliation query failed." }, { status: 503 });
        const results: Array<Record<string, unknown>> = [];
        for (const device of devices.data ?? []) {
          if (!device.paid_until || Date.parse(device.paid_until) > Date.now()) continue;
          if (device.platform === "apple_mdm") {
            const command = await db
              .from("mdm_commands")
              .insert({
                device_id: device.id,
                request_type: "EnableLostMode",
                payload: { Message: "Please contact KoraPay to restore service." },
                issued_by_uid: device.owner_id,
              })
              .select("id")
              .single();
            if (!command.error) {
              await db
                .from("devices")
                .update({
                  state: "locked",
                  apple_lost_mode_active: true,
                  updated_at: new Date().toISOString(),
                })
                .eq("id", device.id);
              if (device.apns_device_token && device.mdm_push_topic) {
                try {
                  await wakeAppleDevice(device.apns_device_token, device.mdm_push_topic);
                } catch {
                  /* command remains queued for the next MDM check-in */
                }
              }
              results.push({
                deviceId: device.id,
                action: "apple_enable_lost_mode",
                commandId: command.data.id,
              });
            }
            continue;
          }
          const dpc = await db
            .from("dpc_devices")
            .select("status,next_command_seq")
            .eq("device_id", device.id)
            .maybeSingle();
          if (dpc.data?.status !== "active") {
            results.push({ deviceId: device.id, action: "android_not_enrolled" });
            continue;
          }
          const seq = Number(dpc.data.next_command_seq) + 1;
          const commandId = crypto.randomUUID();
          const issuedAtMs = Date.now();
          const expiresAtMs = issuedAtMs + 7 * 24 * 60 * 60 * 1000;
          const reason = "Automated overdue reconciliation.";
          const signatureHex = await signDpcCommand({
            deviceId: device.id,
            id: commandId,
            seq,
            action: "LOCK",
            reason,
            leaseUntilMs: Date.parse(device.paid_until),
            issuedAtMs,
            expiresAtMs,
          });
          const inserted = await db.from("dpc_device_commands").insert({
            id: commandId,
            device_id: device.id,
            seq,
            action: "LOCK",
            reason,
            lease_until_ms: Date.parse(device.paid_until),
            issued_at_ms: issuedAtMs,
            expires_at_ms: expiresAtMs,
            signature_hex: signatureHex,
            issued_by_uid: device.owner_id,
          });
          if (!inserted.error) {
            await db
              .from("dpc_devices")
              .update({ next_command_seq: seq })
              .eq("device_id", device.id)
              .eq("next_command_seq", dpc.data.next_command_seq);
            await db
              .from("devices")
              .update({ state: "locked", updated_at: new Date().toISOString() })
              .eq("id", device.id);
            results.push({ deviceId: device.id, action: "android_lock_queued", commandId });
          }
        }
        return Response.json(
          { enabled: true, processed: results.length, results },
          { headers: { "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
