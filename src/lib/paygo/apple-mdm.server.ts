import { sha256Hex } from "./dpc.server";

const MAX_MDM_BODY = 128_000;

export type MdmCheckin = {
  messageType: string;
  udid?: string | undefined;
  enrollmentId?: string | undefined;
  pushMagic?: string | undefined;
  topic?: string | undefined;
  serialNumber?: string | undefined;
  commandUuid?: string | undefined;
  status?: string | undefined;
};

export async function readMdmBody(request: Request): Promise<string | null> {
  const length = request.headers.get("content-length");
  if (length !== null && Number(length) > MAX_MDM_BODY) return null;
  const body = await request.text();
  return body.length <= MAX_MDM_BODY ? body : null;
}

export function parseMdmPlist(xml: string): MdmCheckin {
  const value = (key: string): string | undefined => {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
    const match = xml.match(
      new RegExp(`<key>${escaped}<\\/key>\\s*<(?:string|integer)>([\\s\\S]*?)<\\/`, "iu"),
    );
    return match?.[1]?.trim();
  };
  return {
    messageType: value("MessageType") ?? "",
    udid: value("UDID"),
    enrollmentId: value("EnrollmentID"),
    pushMagic: value("PushMagic"),
    topic: value("Topic"),
    serialNumber: value("SerialNumber"),
    commandUuid: value("CommandUUID"),
    status: value("Status"),
  };
}

export function xmlEscape(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function mdmEmptyResponse(): Response {
  return new Response(null, { status: 200, headers: { "Cache-Control": "no-store" } });
}

export function mdmError(message: string, status = 400): Response {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export function commandPlist(command: {
  id: string;
  requestType: string;
  payload: Record<string, unknown>;
}): string {
  const payload = Object.entries(command.payload)
    .map(
      ([key, value]) => `<key>${xmlEscape(key)}</key><string>${xmlEscape(String(value))}</string>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>CommandUUID</key><string>${xmlEscape(command.id)}</string><key>Command</key><dict><key>RequestType</key><string>${xmlEscape(command.requestType)}</string><key>Command</key><dict>${payload}</dict></dict></dict></plist>`;
}

export async function mdmTokenHash(token: string): Promise<string> {
  return sha256Hex(token);
}

export function providerConfigured(): boolean {
  return (
    process.env["APPLE_MDM_ENABLED"] === "true" && Boolean(process.env["APPLE_MDM_SERVER_URL"])
  );
}
