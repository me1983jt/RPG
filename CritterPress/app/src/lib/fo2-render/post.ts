import { loadColorPal } from "@/lib/palette";
// Port of /workspace/fo2-civ3d/scripts/post3d.py + female/scripts/clean_frm.py + frm.py (write_frm), so FRMs made in the
// browser go through the exact same downscale -> sharpen -> color.pal (1..227) -> hole fill -> shadow -> crop -> encode steps.
export type Pal = Uint8Array; // 256*3, already *4 like frm.load_pal

/** Uses the color.pal the user imported on this device (More → Import color.pal). Never fetches a bundled file. */
export async function loadPal(): Promise<Pal> {
  const rgb = await loadColorPal();
  const p = new Uint8Array(768);
  for (let i = 0; i < 256; i++) {
    p[i * 3] = rgb[i]![0];
    p[i * 3 + 1] = rgb[i]![1];
    p[i * 3 + 2] = rgb[i]![2];
  }
  return p;
}

function srgb2lab(r: number, g: number, b: number): [number, number, number] {
  const lin = (c: number) => { c /= 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; };
  const R = lin(r), G = lin(g), B = lin(b);
  const x = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505, y = 0.2126 * R + 0.7152 * G + 0.0722 * B, z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export class Quantizer {
  lab: Float64Array; shadowIdx: number;
  constructor(public pal: Pal) {
    this.lab = new Float64Array(227 * 3);
    for (let i = 1; i <= 227; i++) { const l = srgb2lab(pal[i * 3]!, pal[i * 3 + 1]!, pal[i * 3 + 2]!); this.lab.set(l, (i - 1) * 3); }
    this.shadowIdx = this.q(26, 23, 20);
  }
  q(r: number, g: number, b: number): number {
    const [L, A, B] = srgb2lab(r, g, b); let best = 0, bd = Infinity;
    for (let k = 0; k < 227; k++) {
      const dl = L - this.lab[k * 3]!, da = A - this.lab[k * 3 + 1]!, db = B - this.lab[k * 3 + 2]!;
      const d = dl * dl * 0.8 + da * da * 1.15 + db * db * 1.15;
      if (d < bd) { bd = d; best = k; }
    }
    return best + 1;
  }
}

/** hi-res straight-alpha sRGB RGBA float image (0..1), w*h*4 */
export type HiRes = { w: number; h: number; rgba: Float32Array };

function gaussK(sigma: number) { const r = Math.floor(4 * sigma + 0.5); const k: number[] = []; let s = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-0.5 * (i / sigma) ** 2); k.push(v); s += v; } return { r, k: k.map((v) => v / s) }; }
const refl = (i: number, n: number) => { // scipy mode='reflect' (d c b a | a b c d | d c b a)
  for (;;) { if (i < 0) i = -i - 1; else if (i >= n) i = 2 * n - i - 1; else return i; }
};
function gauss3(src: Float64Array, w: number, h: number, sigma: number): Float64Array {
  const { r, k } = gaussK(sigma); const tmp = new Float64Array(src.length), out = new Float64Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let j = -r; j <= r; j++) s += k[j + r]! * src[(refl(y + j, h) * w + x) * 3 + c]!; tmp[(y * w + x) * 3 + c] = s; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let j = -r; j <= r; j++) s += k[j + r]! * tmp[(y * w + refl(x + j, w)) * 3 + c]!; out[(y * w + x) * 3 + c] = s; }
  return out;
}
function label(mask: Uint8Array, w: number, h: number, eight: boolean): { lab: Int32Array; n: number } {
  const lab = new Int32Array(w * h); let n = 0; const st: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || lab[i]) continue; n++; lab[i] = n; st.push(i);
    while (st.length) {
      const p = st.pop()!; const x = p % w, y = (p / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; if (!eight && dx && dy) continue;
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const q = Y * w + X; if (mask[q] && !lab[q]) { lab[q] = n; st.push(q); }
      }
    }
  }
  return { lab, n };
}

/** post3d.frame_px: returns palette index image (w/ss x h/ss) */
export function framePx(c: HiRes, shadowAlpha: Float32Array | null, ss: number, Q: Quantizer, sharpen = 0.8, athr = 0.5, shadowThr = 0.42): { idx: Uint8Array; w: number; h: number; edge: boolean } {
  const W = c.w / ss, H = c.h / ss, n = W * H;
  const A = new Float64Array(n), P = new Float64Array(n * 3);
  let edge = false;
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    const i = (y * c.w + x) * 4, a = c.rgba[i + 3]!; if (!a) continue;
    if ((y === 0 || x === 0 || x === c.w - 1 || y === c.h - 1) && a > 0.01) edge = true;
    const o = ((y / ss) | 0) * W + ((x / ss) | 0);
    A[o] += a; P[o * 3] += c.rgba[i]! * a; P[o * 3 + 1] += c.rgba[i + 1]! * a; P[o * 3 + 2] += c.rgba[i + 2]! * a;
  }
  const s2 = ss * ss; let rgb = new Float64Array(n * 3);
  for (let o = 0; o < n; o++) {
    A[o] /= s2; const a = A[o]!;
    for (let k = 0; k < 3; k++) rgb[o * 3 + k] = a > 1e-4 ? Math.min(1, Math.max(0, (P[o * 3 + k]! / s2) / Math.max(a, 1e-4))) * 255 : 0;
  }
  if (sharpen > 0) { const bl = gauss3(rgb, W, H, 0.7); for (let i = 0; i < rgb.length; i++) rgb[i] = Math.min(255, Math.max(0, rgb[i]! + sharpen * (rgb[i]! - bl[i]!))); }
  const mask = new Uint8Array(n); for (let o = 0; o < n; o++) mask[o] = A[o]! >= athr ? 1 : 0;
  const idx = new Uint8Array(n);
  for (let o = 0; o < n; o++) if (mask[o]) idx[o] = Q.q(rgb[o * 3]!, rgb[o * 3 + 1]!, rgb[o * 3 + 2]!);
  // fill 1-2 px enclosed pinholes (binary_fill_holes: background = 4-connected to border)
  const bg = new Uint8Array(n); const st: number[] = [];
  for (let x = 0; x < W; x++) for (const y of [0, H - 1]) { const o = y * W + x; if (!mask[o] && !bg[o]) { bg[o] = 1; st.push(o); } }
  for (let y = 0; y < H; y++) for (const x of [0, W - 1]) { const o = y * W + x; if (!mask[o] && !bg[o]) { bg[o] = 1; st.push(o); } }
  while (st.length) { const p = st.pop()!; const x = p % W, y = (p / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const q = Y * W + X; if (!mask[q] && !bg[q]) { bg[q] = 1; st.push(q); } } }
  const hole = new Uint8Array(n); for (let o = 0; o < n; o++) hole[o] = !mask[o] && !bg[o] ? 1 : 0;
  const hl = label(hole, W, H, false);
  if (hl.n) {
    const groups: number[][] = Array.from({ length: hl.n + 1 }, () => []);
    for (let o = 0; o < n; o++) if (hl.lab[o]) groups[hl.lab[o]!]!.push(o);
    for (let k = 1; k <= hl.n; k++) {
      const g = groups[k]!; if (g.length > 2) continue;
      const ring = new Set<number>();
      for (const p of g) { const x = p % W, y = (p / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const q = Y * W + X; if (mask[q]) ring.add(q); } }
      const med = [0, 1, 2].map((c) => { const v = [...ring].map((q) => rgb[q * 3 + c]!).sort((a, b) => a - b); const m = v.length >> 1; return v.length % 2 ? v[m]! : (v[m - 1]! + v[m]!) / 2; });
      for (const p of g) { rgb[p * 3] = med[0]!; rgb[p * 3 + 1] = med[1]!; rgb[p * 3 + 2] = med[2]!; mask[p] = 1; idx[p] = Q.q(med[0]!, med[1]!, med[2]!); }
    }
  }
  if (shadowAlpha) {
    const S = new Float64Array(n);
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) S[((y / ss) | 0) * W + ((x / ss) | 0)] += shadowAlpha[y * c.w + x]!;
    for (let o = 0; o < n; o++) if (S[o]! / s2 >= shadowThr && !mask[o]) idx[o] = Q.shadowIdx;
  }
  return { idx, w: W, h: H, edge };
}

export type Frame = { w: number; h: number; ox: number; oy: number; px: Uint8Array };

/** post3d.build: crop every facing around the ground anchor (same crop for all frames of a facing) */
export function buildDirs(ims: { idx: Uint8Array; w: number; h: number }[][], anchorPx: [number, number], ss: number, offsets: [number, number][][] | null) {
  const axs = Math.floor(anchorPx[0] / ss), ays = Math.floor(anchorPx[1] / ss);
  const dirs: Frame[][] = []; const sy: number[] = [];
  for (let d = 0; d < 6; d++) {
    const fr = ims[d]!; const W = fr[0]!.w, H = fr[0]!.h;
    let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
    for (const im of fr) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (im.idx[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) {
      // A fully invisible pose still occupies a valid transparent FRM frame.
      sy.push(0);
      dirs.push(fr.map((_, i) => {
        const [ox, oy] = offsets?.[d]?.[i] ?? [0, 0];
        return { w: 1, h: 1, ox, oy, px: new Uint8Array(1) };
      }));
      continue;
    }
    const m = Math.max(axs - x0, x1 - axs), w = 2 * m + 1, h = y1 - y0 + 1;
    sy.push(Math.max(0, y1 - ays));
    dirs.push(fr.map((im, i) => {
      const px = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = axs - m + x; px[y * w + x] = X >= 0 && X < W ? im.idx[(y0 + y) * W + X]! : 0; }
      const o = offsets ? offsets[d]![i]! : [0, 0];
      return { w, h, ox: o[0]!, oy: o[1]!, px };
    }));
  }
  return { dirs, sx: [0, 0, 0, 0, 0, 0], sy };
}

/** clean_frm.py: drop 8-connected specks smaller than 4 px */
export function cleanSpecks(dirs: Frame[][]): number {
  let rm = 0;
  for (const fr of dirs) for (const f of fr) {
    const occ = new Uint8Array(f.px.length); for (let i = 0; i < occ.length; i++) occ[i] = f.px[i] ? 1 : 0;
    const { lab, n } = label(occ, f.w, f.h, true); const cnt = new Int32Array(n + 1);
    for (let i = 0; i < lab.length; i++) cnt[lab[i]!]++;
    for (let i = 0; i < lab.length; i++) if (lab[i] && cnt[lab[i]!]! < 4) { f.px[i] = 0; rm++; }
  }
  return rm;
}

/** frm.write_frm: 62-byte big-endian header + frames */
export function encodeFrm(fps: number, actionFrame: number, dirs: Frame[][], sx: number[], sy: number[], version = 4): Uint8Array {
  const offs: number[] = []; let size = 0;
  for (const fr of dirs) { offs.push(size); for (const f of fr) size += 12 + f.w * f.h; }
  const out = new Uint8Array(62 + size); const dv = new DataView(out.buffer);
  dv.setUint32(0, version); dv.setUint16(4, fps); dv.setUint16(6, actionFrame); dv.setUint16(8, dirs[0]!.length);
  for (let d = 0; d < 6; d++) { dv.setInt16(10 + d * 2, sx[d]!); dv.setInt16(22 + d * 2, sy[d]!); dv.setUint32(34 + d * 4, offs[d]!); }
  dv.setUint32(58, size);
  let p = 62;
  for (const fr of dirs) for (const f of fr) {
    dv.setUint16(p, f.w); dv.setUint16(p + 2, f.h); dv.setUint32(p + 4, f.w * f.h); dv.setInt16(p + 8, f.ox); dv.setInt16(p + 10, f.oy);
    out.set(f.px, p + 12); p += 12 + f.w * f.h;
  }
  return out;
}
