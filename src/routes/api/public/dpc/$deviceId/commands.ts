import { createFileRoute } from "@tanstack/react-router";

function isDpcAction(value: string): value is "LOCK" | "UNLOCK" | "GRACE_WARNING" {
  return value === "LOCK" || value === "UNLOCK" || value === "GRACE_WARNING";
}

export const Route = createFileRoute("/api/public/dpc/$deviceId/commands")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const bearer = request.headers.get("authorization")?.replace(/^Bearer /u, "") ?? "";
        const dpc = await import("@/lib/paygo/dpc.server");
        const credentialValid = await dpc.verifyDpcCredential(params.deviceId, bearer);
        if (!credentialValid) {
          return Response.json({ error: "Invalid device credential." }, { status: 401 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const result = await supabaseAdmin
          .from("dpc_device_commands")
          .select("id, seq, action, reason, lease_until_ms, issued_at_ms, expires_at_ms, state")
          .eq("device_id", params.deviceId)
          .in("state", ["pending", "delivered"])
          .order("seq", { ascending: true })
          .limit(30);
        if (result.error !== null) {
          return Response.json({ error: "Commands could not be retrieved." }, { status: 503 });
        }

        const signedCommands = await Promise.all((result.data ?? []).map(async (row) => {
          if (!isDpcAction(row.action)) {
            return null;
          }
          const action = row.action;
          const command = {
            id: row.id,
            seq: row.seq,
            action,
            reason: row.reason,
            leaseUntilMs: row.lease_until_ms,
            issuedAtMs: row.issued_at_ms,
            expiresAtMs: row.expires_at_ms,
          };
          const signatureHex = await dpc.signDpcCommand({
            deviceId: params.deviceId,
            id: command.id,
            seq: command.seq,
            action: command.action,
            reason: command.reason,
            leaseUntilMs: command.leaseUntilMs,
            issuedAtMs: command.issuedAtMs,
            expiresAtMs: command.expiresAtMs,
          });
          return {
            id: command.id,
            seq: command.seq,
            action: command.action,
            reason: command.reason,
            leaseUntilMs: command.leaseUntilMs,
            issuedAtMs: command.issuedAtMs,
            expiresAtMs: command.expiresAtMs,
            signatureHex,
          };
        }));
        const commands = signedCommands.filter((command) => command !== null);

        if (commands.length > 0) {
          const ids = commands.map((command) => command.id);
          const delivered = await supabaseAdmin
            .from("dpc_device_commands")
            .update({ state: "delivered", delivered_at: new Date().toISOString() })
            .in("id", ids)
            .eq("device_id", params.deviceId);
          if (delivered.error !== null) {
            return Response.json({ error: "Commands could not be marked as delivered." }, { status: 503 });
          }
        }

        return Response.json(
          { commands, serverTimeMs: Date.now() },
          { headers: { "Cache-Control": "no-store" } },
        );
      },
    },
  },
});