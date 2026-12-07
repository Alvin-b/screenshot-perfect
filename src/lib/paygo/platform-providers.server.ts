export class ProviderNotConfiguredError extends Error {
  constructor(provider: string) {
    super(`${provider} integration is not configured.`);
    this.name = "ProviderNotConfiguredError";
  }
}

function providerConfig(name: string): { endpoint: string; token: string } {
  const prefix = name.toUpperCase().replaceAll("-", "_");
  const endpoint = process.env[`${prefix}_ENDPOINT`];
  const token = process.env[`${prefix}_TOKEN`];
  if (!endpoint || !token) throw new ProviderNotConfiguredError(name);
  return { endpoint, token };
}

async function postProvider(name: string, path: string, payload: unknown): Promise<unknown> {
  const config = providerConfig(name);
  const response = await fetch(
    `${config.endpoint.replace(/\/$/u, "")}/${path.replace(/^\//u, "")}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    },
  );
  const text = await response.text();
  if (!response.ok) throw new Error(`${name} provider rejected request (${response.status}).`);
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { raw: text };
  }
}

export function knoxGuardConfigured(): boolean {
  return Boolean(
    process.env["SAMSUNG_KNOX_GUARD_ENDPOINT"] && process.env["SAMSUNG_KNOX_GUARD_TOKEN"],
  );
}
export function zeroTouchConfigured(): boolean {
  return Boolean(
    process.env["ANDROID_ZERO_TOUCH_ENDPOINT"] && process.env["ANDROID_ZERO_TOUCH_TOKEN"],
  );
}
export function transsionConfigured(): boolean {
  return Boolean(process.env["TRANSSION_PAYGO_ENDPOINT"] && process.env["TRANSSION_PAYGO_TOKEN"]);
}
export function imeiBlacklistConfigured(): boolean {
  return Boolean(process.env["IMEI_BLACKLIST_ENDPOINT"] && process.env["IMEI_BLACKLIST_TOKEN"]);
}

export const platformProviders = {
  registerKnoxDevice: (payload: { imei: string; serialNumber?: string }) =>
    postProvider("samsung_knox_guard", "/devices", payload),
  setKnoxLock: (payload: { imei: string; locked: boolean; message?: string }) =>
    postProvider("samsung_knox_guard", "/device-lock", payload),
  registerZeroTouchDevice: (payload: {
    imei: string;
    serialNumber?: string;
    configurationId: string;
  }) => postProvider("android_zero_touch", "/devices", payload),
  assignZeroTouchConfiguration: (payload: { imei: string; configurationId: string }) =>
    postProvider("android_zero_touch", "/configurations/assign", payload),
  applyTranssionPaygoPolicy: (payload: { imei: string; loanId: string; locked: boolean }) =>
    postProvider("transsion_paygo", "/policies", payload),
  blacklistImei: (payload: { imei: string; reason: string }) =>
    postProvider("imei_blacklist", "/blacklist", payload),
};

export async function wakeAppleDevice(deviceToken: string, topic: string): Promise<void> {
  const bearer = process.env["APPLE_APNS_BEARER_TOKEN"];
  if (!bearer) throw new ProviderNotConfiguredError("Apple APNs");
  const response = await fetch(
    `https://api.push.apple.com/3/device/${encodeURIComponent(deviceToken)}`,
    {
      method: "POST",
      headers: {
        authorization: `bearer ${bearer}`,
        "apns-topic": topic,
        "content-type": "application/json",
      },
      body: JSON.stringify({}),
    },
  );
  if (!response.ok) throw new Error(`Apple APNs rejected the wake request (${response.status}).`);
}
