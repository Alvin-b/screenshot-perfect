import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { signDpcCommand } from "./dpc.server";
import { wakeAppleDevice } from "./platform-providers.server";

type AdminClient = SupabaseClient<Database>;

export type RepaymentDeviceAction =
  | { platform: "android_dpc"; action: "queued" | "not_enrolled"; commandId?: string }
  | { platform: "apple_mdm"; action: "mdm_unlock_pending"; commandId?: string };

/**
 * Applies the platform-independent repayment event to the device fleet.
 * Apple remains configuration-gated until an APNs/MDM provider is connected.
 */
export async function applyRepaymentDeviceAction(
  supabaseAdmin: AdminClient,
  loanId: string,
  receipt: string,
): Promise<RepaymentDeviceAction | null> {
  const deviceResult = await supabaseAdmin
    .from("devices")
    .select("id, owner_id, platform, state, paid_until, lease_seq, grace_hours")
    .eq("loan_id", loanId)
    .maybeSingle();
  if (deviceResult.error !== null) {
    throw new Error("The repayment was recorded, but the linked device could not be loaded.");
  }
  if (deviceResult.data === null) return null;

  const device = deviceResult.data;
  if (device.platform === "apple_mdm") {
    const db = supabaseAdmin as any;
    const queued = await db
      .from("mdm_commands")
      .insert({
        device_id: device.id,
        request_type: "DisableLostMode",
        payload: { Message: "Verified repayment received." },
        issued_by_uid: device.owner_id,
      })
      .select("id")
      .single();
    if (queued.error)
      throw new Error("The repayment was recorded, but the Apple MDM command could not be queued.");
    const apple = await db
      .from("devices")
      .select("apns_device_token,apns_push_magic,mdm_push_topic")
      .eq("id", device.id)
      .maybeSingle();
    if (apple.data?.apns_device_token && apple.data?.mdm_push_topic) {
      try {
        await wakeAppleDevice(apple.data.apns_device_token, apple.data.mdm_push_topic);
      } catch (error) {
        console.warn("Apple MDM command queued but APNs wake failed", error);
      }
    }
    return { platform: "apple_mdm", action: "mdm_unlock_pending", commandId: queued.data.id };
  }

  const reason = `Verified repayment receipt ${receipt}.`;
  const existingCommand = await supabaseAdmin
    .from("dpc_device_commands")
    .select("id")
    .eq("device_id", device.id)
    .eq("action", "UNLOCK")
    .eq("reason", reason)
    .maybeSingle();
  if (existingCommand.error !== null) {
    throw new Error(
      "The repayment was recorded, but the Android command queue could not be checked.",
    );
  }
  if (existingCommand.data !== null) {
    return { platform: "android_dpc", action: "queued", commandId: existingCommand.data.id };
  }

  const leaseUntilMs = Math.max(
    Date.now() + Math.max(1, device.grace_hours) * 60 * 60 * 1000,
    device.paid_until === null ? 0 : Date.parse(device.paid_until),
  );
  const nextLeaseSeq = device.lease_seq + 1;
  const dpc = await supabaseAdmin
    .from("dpc_devices")
    .select("next_command_seq, status")
    .eq("device_id", device.id)
    .maybeSingle();
  if (dpc.error !== null) {
    throw new Error(
      "The repayment was recorded, but the Android command queue could not be checked.",
    );
  }

  const unlocked = await supabaseAdmin
    .from("devices")
    .update({
      state: "unlocked",
      paid_until: new Date(leaseUntilMs).toISOString(),
      lease_seq: nextLeaseSeq,
      updated_at: new Date().toISOString(),
    })
    .eq("id", device.id)
    .eq("lease_seq", device.lease_seq);
  if (unlocked.error !== null) {
    throw new Error("The repayment was recorded, but the device lease could not be extended.");
  }

  if (dpc.data?.status !== "active") {
    return { platform: "android_dpc", action: "not_enrolled" };
  }

  const commandSeq = dpc.data.next_command_seq + 1;
  const commandId = crypto.randomUUID();
  const issuedAtMs = Date.now();
  const expiresAtMs = issuedAtMs + 7 * 24 * 60 * 60 * 1000;
  const signatureHex = await signDpcCommand({
    deviceId: device.id,
    id: commandId,
    seq: commandSeq,
    action: "UNLOCK",
    reason,
    leaseUntilMs,
    issuedAtMs,
    expiresAtMs,
  });

  const command = await supabaseAdmin.from("dpc_device_commands").insert({
    id: commandId,
    device_id: device.id,
    seq: commandSeq,
    action: "UNLOCK",
    reason,
    lease_until_ms: leaseUntilMs,
    issued_at_ms: issuedAtMs,
    expires_at_ms: expiresAtMs,
    signature_hex: signatureHex,
    issued_by_uid: device.owner_id,
  });
  if (command.error !== null) {
    throw new Error(
      "The repayment was recorded, but the Android unlock command could not be queued.",
    );
  }

  const sequence = await supabaseAdmin
    .from("dpc_devices")
    .update({ next_command_seq: commandSeq })
    .eq("device_id", device.id)
    .eq("next_command_seq", dpc.data.next_command_seq);
  if (sequence.error !== null) {
    throw new Error(
      "The repayment was recorded, but the Android command sequence could not be advanced.",
    );
  }

  return { platform: "android_dpc", action: "queued", commandId };
}
