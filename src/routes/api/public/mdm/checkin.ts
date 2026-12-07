import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/mdm/checkin")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const mdm = await import("@/lib/paygo/apple-mdm.server");
        const body = await mdm.readMdmBody(request);
        if (body === null) return mdm.mdmError("MDM body is too large.", 413);
        const checkin = mdm.parseMdmPlist(body);
        if (!["Authenticate", "TokenUpdate", "CheckOut"].includes(checkin.messageType)) {
          return mdm.mdmError("Unsupported MDM check-in message.");
        }
        if (!checkin.udid && !checkin.serialNumber)
          return mdm.mdmError("UDID or serial number is required.");

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as any;
        let query = db
          .from("devices")
          .select("id,platform,mdm_udid,serial_number")
          .eq("platform", "apple_mdm");
        if (checkin.udid) query = query.eq("mdm_udid", checkin.udid);
        else query = query.eq("serial_number", checkin.serialNumber);
        const found = await query.maybeSingle();
        if (found.error) return mdm.mdmError("MDM registry unavailable.", 503);
        if (!found.data && process.env["APPLE_MDM_ALLOW_AUTO_ENROLL"] !== "true") {
          return mdm.mdmError("Device is not pre-enrolled in Apple Business Manager.", 403);
        }
        if (!found.data)
          return mdm.mdmError("Auto-enrollment requires a pre-provisioned device record.", 403);

        if (checkin.messageType === "CheckOut") {
          await db
            .from("devices")
            .update({
              mdm_push_topic: null,
              mdm_auth_token_hash: null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", found.data.id);
        } else {
          await db
            .from("devices")
            .update({
              mdm_udid: checkin.udid ?? found.data.mdm_udid,
              serial_number: checkin.serialNumber ?? found.data.serial_number,
              mdm_push_topic: checkin.topic ?? null,
              mdm_auth_token_hash: checkin.enrollmentId
                ? await mdm.mdmTokenHash(checkin.enrollmentId)
                : null,
              enrollment_status: "enrolled",
              updated_at: new Date().toISOString(),
            })
            .eq("id", found.data.id);
        }
        return mdm.mdmEmptyResponse();
      },
    },
  },
});
