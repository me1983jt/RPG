// Talks to the 3D maker (civ3d_server.py) that runs on a desktop/box. The phone never runs Blender.
import { Capacitor, CapacitorHttp } from "@capacitor/core";

const KEY = "critter-press.maker-url";
export function getMakerUrl(): string {
  try { return (localStorage.getItem(KEY) ?? "").trim().replace(/\/+$/, ""); } catch { return ""; }
}
export function setMakerUrl(v: string) {
  try { if (v.trim()) localStorage.setItem(KEY, v.trim()); else localStorage.removeItem(KEY); } catch { /* ignore */ }
}

async function call(method: "GET" | "POST", path: string, body?: unknown): Promise<any> {
  const url = getMakerUrl() + path;
  if (!getMakerUrl()) throw new Error("No 3D maker address set (More → 3D maker address).");
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.request({ url, method, headers: { "Content-Type": "application/json" }, data: body, connectTimeout: 15000, readTimeout: 120000 });
    if (res.status >= 400) throw new Error(`maker said ${res.status}: ${typeof res.data === "string" ? res.data : JSON.stringify(res.data)}`);
    return typeof res.data === "string" ? JSON.parse(res.data) : res.data;
  }
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) throw new Error(`maker said ${res.status}: ${text}`);
  return JSON.parse(text);
}

function toB64(bytes: Uint8Array): string {
  let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(b64: string): Uint8Array {
  const s = atob(b64); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out;
}

export type MakerJob = {
  id: string; stage: "model" | "model-ready" | "frms" | "done" | "error"; message: string; progress: number;
  preview_b64?: string; colours?: Record<string, number[]>; codes_done?: string[]; codes_available?: string[];
};
export async function health(): Promise<{ ok: boolean; actions: string[]; version: string }> { return call("GET", "/api/health"); }
export async function startModel(image: Uint8Array, name: string): Promise<MakerJob> { return call("POST", "/api/model", { image_b64: toB64(image), name }); }
export async function getJob(id: string): Promise<MakerJob> { return call("GET", `/api/jobs/${id}`); }
export async function startFrms(id: string, name: string): Promise<MakerJob> { return call("POST", `/api/jobs/${id}/frms`, { name }); }
export async function getZip(id: string): Promise<Uint8Array> { const r = await call("GET", `/api/jobs/${id}/zip`); return fromB64(r.zip_b64); }
