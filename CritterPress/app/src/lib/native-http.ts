import { Capacitor, CapacitorHttp } from "@capacitor/core";

export type JsonObject = Record<string, unknown>;

export type PostJsonResult = {
  status: number;
  data: unknown;
  text: string;
};

export type HttpBridge = {
  postJson: (url: string, body: unknown, apiKey: string, timeoutMs?: number) => Promise<PostJsonResult>;
  getBinary: (url: string, apiKey?: string) => Promise<Uint8Array>;
};

let testBridge: HttpBridge | null = null;

export function setHttpBridgeForTests(bridge: HttpBridge | null) {
  testBridge = bridge;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function postJson(url: string, body: unknown, apiKey: string, timeoutMs = 120_000): Promise<PostJsonResult> {
  if (testBridge) return testBridge.postJson(url, body, apiKey, timeoutMs);
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.request({
      url,
      method: "POST",
      headers,
      data: body,
      connectTimeout: 30_000,
      readTimeout: timeoutMs,
    });
    const raw = res.data;
    const text = typeof raw === "string" ? raw : JSON.stringify(raw ?? {});
    const data = typeof raw === "string" ? parseJson(raw) : raw;
    return { status: res.status, data, text };
  }
  const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, data: parseJson(text), text };
}

export async function getBinary(url: string, apiKey?: string): Promise<Uint8Array> {
  if (testBridge) return testBridge.getBinary(url, apiKey);
  const headers: Record<string, string> = {};
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.request({
      url,
      method: "GET",
      headers,
      responseType: "arraybuffer",
      connectTimeout: 30_000,
      readTimeout: 60_000,
    });
    if (res.status < 200 || res.status >= 300) throw new Error(`Could not download image (${res.status}).`);
    const data = res.data;
    if (typeof data === "string") {
      const bin = atob(data.includes(",") ? data.slice(data.indexOf(",") + 1) : data);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
      return out;
    }
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    throw new Error("The image download was empty.");
  }
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`Could not download image (${res.status}).`);
  return new Uint8Array(await res.arrayBuffer());
}

export function bytesToDataUrl(bytes: Uint8Array, mime = "image/png"): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(bin)}`;
}
