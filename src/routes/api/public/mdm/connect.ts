import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/mdm/connect")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const mdm = await import("@/lib/paygo/apple-mdm.server");
        const body = await mdm.readMdmBody(request);
        if (body === null) return mdm.mdmError("MDM body is too large.", 413);
        const reported = mdm.parseMdmPlist(body);
        const udid = reported.udid ?? request.headers.get("x-mdm-udid") ?? "";
        if (!udid) return mdm.mdmError("MDM UDID is required.");

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as any;
        const deviceResult = await db
          .from("devices")
          .select("id,platform,mdm_auth_token_hash")
          .eq("platform", "apple_mdm")
          .eq("mdm_udid", udid)
          .maybeSingle();
        if (deviceResult.error) return mdm.mdmError("MDM registry unavailable.", 503);
        if (!deviceResult.data) return mdm.mdmError("Unknown supervised device.", 401);

        if (reported.commandUuid && reported.status) {
          await db
            .from("mdm_commands")
            .update({
              status:
                reported.status === "Acknowledged" || reported.status === "Idle"
                  ? "acknowledged"
                  : "failed",
              result: reported,
              acknowledged_at: new Date().toISOString(),
            })
            .eq("id", reported.commandUuid)
            .eq("device_id", deviceResult.data.id)
            .in("status", ["sent", "pending"]);
        }

        const next = await db
          .from("mdm_commands")
          .select("id,request_type,payload")
          .eq("device_id", deviceResult.data.id)
          .eq("status", "pending")
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();
        if (next.error) return mdm.mdmError("MDM command queue unavailable.", 503);
        if (!next.data)
          return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

        await db
          .from("mdm_commands")
          .update({ status: "sent", sent_at: new Date().toISOString() })
          .eq("id", next.data.id);
        return new Response(
          mdm.commandPlist({
            id: next.data.id,
            requestType: next.data.request_type,
            payload: next.data.payload ?? {},
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/xml; charset=utf-8",
              "Cache-Control": "no-store",
            },
          },
        );
      },
    },
  },
});
