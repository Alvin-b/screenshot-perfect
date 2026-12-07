import { createFileRoute } from "@tanstack/react-router";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export const Route = createFileRoute("/api/public/mdm/profile")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const deviceId = url.searchParams.get("deviceId") ?? "";
        const token = url.searchParams.get("token") ?? "";
        const serverUrl = process.env["APPLE_MDM_SERVER_URL"];
        const topic = process.env["APPLE_MDM_TOPIC"];
        const cert = process.env["APPLE_MDM_IDENTITY_CERT_P12_BASE64"];
        const password = process.env["APPLE_MDM_IDENTITY_CERT_PASSWORD"];
        if (!serverUrl || !topic || !cert || !password) {
          return Response.json(
            { error: "Apple MDM identity certificate, topic, and server URL are not configured." },
            { status: 503 },
          );
        }
        if (!deviceId || token.length < 32 || token.length > 256)
          return Response.json({ error: "Invalid enrollment request." }, { status: 400 });
        const { sha256Hex } = await import("@/lib/paygo/dpc.server");
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as any;
        const record = await db
          .from("mdm_enrollment_tokens")
          .select("token_hash,device_id,expires_at,consumed_at")
          .eq("token_hash", await sha256Hex(token))
          .eq("device_id", deviceId)
          .maybeSingle();
        if (
          record.error ||
          !record.data ||
          record.data.consumed_at ||
          Date.parse(record.data.expires_at) <= Date.now()
        )
          return Response.json(
            { error: "Enrollment token is invalid or expired." },
            { status: 401 },
          );
        const consumed = await db
          .from("mdm_enrollment_tokens")
          .update({ consumed_at: new Date().toISOString() })
          .eq("token_hash", record.data.token_hash)
          .is("consumed_at", null);
        if (consumed.error)
          return Response.json(
            { error: "Enrollment token could not be consumed." },
            { status: 503 },
          );

        const uuid = crypto.randomUUID();
        const profile = `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>PayloadContent</key><array><dict><key>PayloadContent</key><dict><key>CheckInURL</key><string>${escapeXml(serverUrl)}/api/public/mdm/checkin</string><key>ServerURL</key><string>${escapeXml(serverUrl)}/api/public/mdm/connect</string><key>Topic</key><string>${escapeXml(topic)}</string><key>CheckOutWhenRemoved</key><true/><key>PayloadCertificateUUID</key><string>${uuid}</string></dict><key>PayloadDescription</key><string>KoraPay supervised device management</string><key>PayloadDisplayName</key><string>KoraPay Device Management</string><key>PayloadIdentifier</key><string>com.korapay.paygo.mdm.${deviceId}</string><key>PayloadOrganization</key><string>KoraPay</string><key>PayloadType</key><string>com.apple.mdm</string><key>PayloadUUID</key><string>${uuid}</string><key>PayloadVersion</key><integer>1</integer></dict><dict><key>PayloadCertificateFileName</key><string>korapay-mdm-identity.p12</string><key>PayloadContent</key><data>${cert}</data><key>PayloadDescription</key><string>MDM identity certificate</string><key>PayloadDisplayName</key><string>KoraPay MDM Identity</string><key>PayloadIdentifier</key><string>com.korapay.paygo.mdm.identity.${deviceId}</string><key>PayloadOrganization</key><string>KoraPay</string><key>PayloadType</key><string>com.apple.security.pkcs12</string><key>PayloadUUID</key><string>${crypto.randomUUID()}</string><key>PayloadVersion</key><integer>1</integer><key>Password</key><string>${escapeXml(password)}</string></dict></array><key>PayloadDescription</key><string>KoraPay supervised enrollment profile</string><key>PayloadDisplayName</key><string>KoraPay Device Guard</string><key>PayloadIdentifier</key><string>com.korapay.paygo.mdm.profile.${deviceId}</string><key>PayloadOrganization</key><string>KoraPay</string><key>PayloadRemovalDisallowed</key><true/><key>PayloadType</key><string>Configuration</string><key>PayloadUUID</key><string>${crypto.randomUUID()}</string><key>PayloadVersion</key><integer>1</integer></dict></plist>`;
        return new Response(profile, {
          headers: {
            "Content-Type": "application/x-apple-aspen-config; charset=utf-8",
            "Content-Disposition": `attachment; filename="korapay-${deviceId}.mobileconfig"`,
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});
