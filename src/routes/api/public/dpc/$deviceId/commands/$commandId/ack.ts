import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const acknowledgementSchema = z.object({
  outcome: z.enum(["applied", "rejected", "expired"]),
  detail: z.string().max(240).default(""),
});

export const Route = createFileRoute("/api/public/dpc/$deviceId/commands/$commandId/ack")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        if (!/^[0-9a-f-]{36}$/iu.test(params.commandId)) {
          return Response.json({ error: "Invalid command identifier." }, { status: 400 });
        }
        const bearer = request.headers.get("authorization")?.replace(/^Bearer /u, "") ?? "";
        const dpc = await import("@/lib/paygo/dpc.server");
        const credentialValid = await dpc.verifyDpcCredential(params.deviceId, bearer);
        if (!credentialValid) {
          return Response.json({ error: "Invalid device credential." }, { status: 401 });
        }

        const parsed = await dpc.readJsonBody(request, acknowledgementSchema);
        if (parsed === null) {
          return Response.json({ error: "Invalid command acknowledgement." }, { status: 400 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const command = await supabaseAdmin
          .from("dpc_device_commands")
          .select("action, lease_until_ms, state")
          .eq("device_id", params.deviceId)
          .eq("id", params.commandId)
          .maybeSingle();
        if (command.error !== null || command.data === null) {
          return Response.json({ error: "Command was not found." }, { status: 404 });
        }
        if (command.data.state === "acknowledged") {
          return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
        }

        const now = new Date().toISOString();
        const acknowledgement = await supabaseAdmin
          .from("dpc_device_commands")
          .update({
            state: "acknowledged",
            outcome: parsed.outcome,
            detail: parsed.detail,
            acknowledged_at: now,
          })
          .eq("id", params.commandId)
          .eq("device_id", params.deviceId);
        if (acknowledgement.error !== null) {
          return Response.json({ error: "Command acknowledgement could not be saved." }, { status: 503 });
        }

        if (parsed.outcome === "applied") {
          const nextState =
            command.data.action === "LOCK"
              ? "locked"
              : command.data.action === "UNLOCK"
                ? "unlocked"
                : "grace_warning";
          const deviceUpdate =
            command.data.action === "UNLOCK"
              ? await supabaseAdmin
                  .from("devices")
                  .update({
                    state: nextState,
                    paid_until: new Date(command.data.lease_until_ms).toISOString(),
                    updated_at: now,
                  })
                  .eq("id", params.deviceId)
              : await supabaseAdmin
                  .from("devices")
                  .update({ state: nextState, updated_at: now })
                  .eq("id", params.deviceId);
          if (deviceUpdate.error !== null) {
            return Response.json({ error: "The device status could not be updated." }, { status: 503 });
          }
        }

        return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});