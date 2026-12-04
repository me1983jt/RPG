export type Rgb = readonly [number, number, number];

/** Official FO2 usable indices: 1–228. 0 is transparent. 229–254 cycle. Never write 229–254. */
export const FIRST_SAFE_INDEX = 1;
export const LAST_SAFE_INDEX = 228;
export const TRANSPARENT_INDEX = 0;

/** localStorage key for the raw 768-byte color.pal the user imported (not an API key). */
const STORE_KEY = "critter-press.color-pal";

let cached: Rgb[] | null = null;
let cachedBytes: Uint8Array | null = null;

export function parseColorPal(bytes: Uint8Array): Rgb[] {
  if (bytes.byteLength < 768) throw new Error("color.pal is too short. Need the 768-byte Fallout 2 palette file.");
  const pal: Rgb[] = [];
  for (let i = 0; i < 256; i += 1) {
    const o = i * 3;
    pal.push([
      Math.min(255, bytes[o]! * 4),
      Math.min(255, bytes[o + 1]! * 4),
      Math.min(255, bytes[o + 2]! * 4),
    ]);
  }
  return pal;
}

function persistRaw(bytes: Uint8Array) {
  cachedBytes = bytes.slice(0, 768);
  cached = parseColorPal(cachedBytes);
  try {
    let bin = "";
    for (let i = 0; i < cachedBytes.length; i += 1) bin += String.fromCharCode(cachedBytes[i]!);
    localStorage.setItem(STORE_KEY, btoa(bin));
  } catch {
    // Preview still works this session even if storage is blocked.
  }
}

/** Remember a user-supplied color.pal (from their own Fallout 2 copy). Not bundled. */
export function importColorPalBytes(bytes: Uint8Array): Rgb[] {
  persistRaw(bytes);
  return cached!;
}

export function clearStoredPalette() {
  cached = null;
  cachedBytes = null;
  try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
}

export function hasStoredPalette(): boolean {
  if (cached) return true;
  try { return !!localStorage.getItem(STORE_KEY); } catch { return false; }
}

/** Load the palette previously imported on this device. Does not fetch a bundled file. */
export async function loadColorPal(): Promise<Rgb[]> {
  if (cached) return cached;
  try {
    const stored = localStorage.getItem(STORE_KEY);
    if (stored) {
      const raw = Uint8Array.from(atob(stored), (c) => c.charCodeAt(0));
      persistRaw(raw);
      return cached!;
    }
  } catch { /* fall through */ }
  throw new Error("Import your Fallout 2 color.pal first (More → Import color.pal). Use the file from your own game copy; it is not bundled with this app.");
}

export function setColorPalForTests(bytes: Uint8Array) {
  cachedBytes = bytes.slice(0, 768);
  cached = parseColorPal(cachedBytes);
}

export function getCachedPalette(): Rgb[] {
  if (!cached) throw new Error("color.pal has not been loaded yet.");
  return cached;
}

export function nearestSafeIndex(r: number, g: number, b: number, pal = getCachedPalette()): number {
  let best = FIRST_SAFE_INDEX;
  let bestDist = Infinity;
  for (let i = FIRST_SAFE_INDEX; i <= LAST_SAFE_INDEX; i += 1) {
    const c = pal[i]!;
    const dr = r - c[0];
    const dg = g - c[1];
    const db = b - c[2];
    const dist = 3 * dr * dr + 4 * dg * dg + 2 * db * db;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

export function rgbaToIndices(data: Uint8ClampedArray, pal = getCachedPalette()): Uint8Array {
  const out = new Uint8Array(data.length / 4);
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const a = data[i + 3]!;
    if (a < 128) {
      out[p] = TRANSPARENT_INDEX;
      continue;
    }
    out[p] = nearestSafeIndex(data[i]!, data[i + 1]!, data[i + 2]!, pal);
  }
  return out;
}

export function indicesToRgba(pixels: Uint8Array, pal = getCachedPalette()): Uint8ClampedArray {
  const out = new Uint8ClampedArray(pixels.length * 4);
  for (let i = 0; i < pixels.length; i += 1) {
    const idx = pixels[i]!;
    const o = i * 4;
    if (idx === TRANSPARENT_INDEX) {
      out[o] = 0;
      out[o + 1] = 0;
      out[o + 2] = 0;
      out[o + 3] = 0;
      continue;
    }
    const c = pal[idx] ?? pal[0]!;
    out[o] = c[0];
    out[o + 1] = c[1];
    out[o + 2] = c[2];
    out[o + 3] = 255;
  }
  return out;
}

export function usedForbiddenIndices(pixels: Uint8Array): number[] {
  const seen = new Set<number>();
  for (const v of pixels) {
    if (v >= 229) seen.add(v);
  }
  return [...seen].sort((a, b) => a - b);
}
