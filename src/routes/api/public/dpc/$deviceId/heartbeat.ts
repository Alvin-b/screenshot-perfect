import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const heartbeatSchema = z.object({
  batteryPct: z.number().int().min(-1).max(100).optional(),
  appVersion: z.string().max(40).optional(),
  androidVersion: z.string().max(40).optional(),
  // Lease and lock state are accepted for forward-compatible clients but are
  // deliberately not trusted here; payment and command handlers are the only
  // server-authoritative writers for those fields.
  leaseSeq: z.number().int().min(1).max(1_000_000_000).optional(),
  paidUntilMs: z.number().int().positive().max(9_999_999_999_999).optional(),
  lockState: z.enum(["locked", "unlocked", "grace_warning"]).optional(),
});

export const Route = createFileRoute("/api/public/dpc/$deviceId/heartbeat")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const bearer = request.headers.get("authorization")?.replace(/^Bearer /u, "") ?? "";
        const dpc = await import("@/lib/paygo/dpc.server");
        const credentialValid = await dpc.verifyDpcCredential(params.deviceId, bearer);
        if (!credentialValid) {
          return Response.json({ error: "Invalid device credential." }, { status: 401 });
        }

        const parsed = await dpc.readJsonBody(request, heartbeatSchema);
        if (parsed === null) {
          return Response.json({ error: "Invalid device check-in." }, { status: 400 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const now = new Date().toISOString();
        const dpcUpdate = await supabaseAdmin
          .from("dpc_devices")
          .update({
            battery_pct:
              parsed.batteryPct !== undefined && parsed.batteryPct >= 0 ? parsed.batteryPct : null,
            app_version: parsed.appVersion ?? "",
            android_version: parsed.androidVersion ?? "",
            last_seen_at: now,
          })
          .eq("device_id", params.deviceId);
        if (dpcUpdate.error !== null) {
          return Response.json(
            { error: "Device check-in could not be recorded." },
            { status: 503 },
          );
        }

        const basicUpdate = await supabaseAdmin
          .from("devices")
          .update({ last_seen: now })
          .eq("id", params.deviceId)
          .eq("enrollment_status", "enrolled");
        if (basicUpdate.error !== null) {
          return Response.json(
            { error: "Device check-in could not be recorded." },
            { status: 503 },
          );
        }

        return Response.json(
          { ok: true, serverTimeMs: Date.now() },
          { headers: { "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
