import type { z } from "zod";

import { offlineTokenPayload } from "./rules";

const encoder = new TextEncoder();

export type DpcCommandToSign = {
  deviceId: string;
  id: string;
  seq: number;
  action: "LOCK" | "UNLOCK" | "GRACE_WARNING";
  reason: string;
  leaseUntilMs: number;
  issuedAtMs: number;
  expiresAtMs: number;
};

export function createOpaqueToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCodePoint(byte);
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export async function readJsonBody<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<z.output<Schema> | null> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null && Number(contentLength) > 16_000) {
    return null;
  }

  const body = await request.text();
  if (body.length > 16_000) {
    return null;
  }

  try {
    const bodyValue: unknown = JSON.parse(body);
    const parsed = schema.safeParse(bodyValue);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return toHex(new Uint8Array(digest));
}

export async function verifyHmacSha256Hex(
  value: string,
  signatureHex: string,
  secret: string,
): Promise<boolean> {
  if (secret.length < 32 || !/^[a-f0-9]{64}$/iu.test(signatureHex)) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(value));
  return constantTimeHexEqual(toHex(new Uint8Array(digest)), signatureHex.toLowerCase());
}

export function deriveOfflineKeyHex(deviceId: string): Promise<string> {
  return signWithGatewaySecret(`korapay-device-prov:${deviceId}`);
}

export async function signDpcCommand(command: DpcCommandToSign): Promise<string> {
  const commandKeyHex = await signWithGatewaySecret(
    `korapay-dpc-command-key:v1:${command.deviceId}`,
  );
  const commandKey = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(fromHex(commandKeyHex)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const canonical = [
    "korapay-dpc-command-v1",
    command.deviceId,
    command.id,
    String(command.seq),
    command.action,
    command.reason,
    String(command.leaseUntilMs),
    String(command.issuedAtMs),
    String(command.expiresAtMs),
  ].join("|");
  const signature = await crypto.subtle.sign("HMAC", commandKey, encoder.encode(canonical));
  return toHex(new Uint8Array(signature));
}

export async function createOfflineUnlockPin(
  deviceId: string,
  currentLeaseSeq: number,
  extensionDays: number,
): Promise<{ unlockPin: string; nextLeaseSeq: number }> {
  if (!Number.isInteger(extensionDays) || extensionDays < 1 || extensionDays > 90) {
    throw new Error("Choose an offline lease extension from 1 to 90 days.");
  }

  const offlineKeyHex = await deriveOfflineKeyHex(deviceId);
  const offlineKey = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(fromHex(offlineKeyHex)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const nextLeaseSeq = currentLeaseSeq + 1;
  const payload = offlineTokenPayload(deviceId, "", nextLeaseSeq, extensionDays);
  const digest = new Uint8Array(
    await crypto.subtle.sign("HMAC", offlineKey, encoder.encode(payload)),
  );
  const firstWord = new DataView(digest.buffer, digest.byteOffset, digest.byteLength).getInt32(
    0,
    false,
  );
  const positiveWord = ((firstWord % 2 ** 31) + 2 ** 31) % 2 ** 31;
  const tag = String(positiveWord % 100_000_000).padStart(8, "0");
  const dayPrefix = String(extensionDays).padStart(2, "0");

  return {
    unlockPin: `${dayPrefix}-${tag.slice(0, 4)}-${tag.slice(4, 8)}`,
    nextLeaseSeq,
  };
}

export async function verifyDpcCredential(deviceId: string, token: string): Promise<boolean> {
  if (token.length === 0 || token.length > 256 || deviceId.length === 0 || deviceId.length > 128) {
    return false;
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("dpc_devices")
    .select("api_token_hash, status")
    .eq("device_id", deviceId)
    .maybeSingle();
  if (error !== null || data === null || data.status !== "active") {
    return false;
  }
  return constantTimeHexEqual(data.api_token_hash, await sha256Hex(token));
}

export async function claimDpcEnrollment(input: {
  enrollmentToken: string;
  model: string;
  androidVersion: string;
  appVersion: string;
  serialNumber: string;
  imei: string;
}): Promise<{
  deviceId: string;
  apiToken: string;
  commandKeyHex: string;
  offlineKeyHex: string;
  imei: string;
  paidUntilMs: number;
  leaseSeq: number;
  graceHours: number;
}> {
  if (input.enrollmentToken.length === 0 || input.enrollmentToken.length > 128) {
    throw new Error("Invalid enrollment token.");
  }

  const apiToken = createOpaqueToken();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const rpc = supabaseAdmin.rpc as unknown as (
    name: string,
    args: Record<string, string>,
  ) => Promise<{ data: Array<Record<string, number | string>> | null; error: unknown }>;
  const { data, error } = await rpc("claim_dpc_enrollment_v2", {
    _token_hash: await sha256Hex(input.enrollmentToken),
    _api_token_hash: await sha256Hex(apiToken),
    _model: input.model.slice(0, 100),
    _android_version: input.androidVersion.slice(0, 40),
    _app_version: input.appVersion.slice(0, 40),
    _serial_number: input.serialNumber.trim().slice(0, 128),
    _imei: input.imei.trim(),
  });
  if (error !== null) {
    throw new Error("Enrollment code is invalid, expired, or already used.");
  }

  const enrollment = data?.[0];
  if (enrollment === undefined) {
    throw new Error("Enrollment could not be completed.");
  }
  const deviceId = enrollment["out_device_id"];
  const paidUntilMs = enrollment["out_paid_until_ms"];
  const leaseSeq = enrollment["out_lease_seq"];
  const graceHours = enrollment["out_grace_hours"];
  if (
    typeof deviceId !== "string" ||
    typeof paidUntilMs !== "number" ||
    typeof leaseSeq !== "number" ||
    typeof graceHours !== "number"
  ) {
    throw new Error("Enrollment response was malformed.");
  }

  return {
    deviceId,
    apiToken,
    commandKeyHex: await signWithGatewaySecret(`korapay-dpc-command-key:v1:${deviceId}`),
    offlineKeyHex: await deriveOfflineKeyHex(deviceId),
    imei: input.imei,
    paidUntilMs,
    leaseSeq,
    graceHours,
  };
}

async function signWithGatewaySecret(message: string): Promise<string> {
  const secret = process.env["DPC_SIGNING_SECRET"];
  if (secret === undefined || secret.length < 32) {
    throw new Error("Device signing is not configured.");
  }

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return toHex(new Uint8Array(signature));
}

function fromHex(value: string): Uint8Array {
  if (value.length === 0 || value.length % 2 !== 0 || !/^[a-f0-9]+$/iu.test(value)) {
    throw new Error("Device signing material is invalid.");
  }

  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < value.length; index += 2) {
    const high = Number.parseInt(value.slice(index, index + 1), 16);
    const low = Number.parseInt(value.slice(index + 1, index + 2), 16);
    bytes[index / 2] = (high << 4) | low;
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.length);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeHexEqual(left: string, right: string): boolean {
  if (left.length !== right.length) {
    return false;
  }
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= (left.codePointAt(index) ?? 0) ^ (right.codePointAt(index) ?? 0);
  }
  return difference === 0;
}
