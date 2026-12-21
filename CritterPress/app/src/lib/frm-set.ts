// A set of Fallout 2 FRM files kept byte-for-byte. Nothing is re-encoded on import, so nothing is lost on export.
// Handles .FRM (all 6 facings) and .FR0-.FR5 (one facing each), any 6-char critter prefix, and zips (nested folders ok).
import { unzipSync, zipSync, strToU8 } from "fflate";
import { codeInfo } from "@/lib/fo2-codes";

export type FrmFrameData = { width: number; height: number; offsetX: number; offsetY: number; pixels: Uint8Array };
export type FrmData = {
  version: number; fps: number; actionFrame: number; framesPerDirection: number;
  shiftX: number[]; shiftY: number[]; dirOffsets: number[]; dataSize: number;
  directions: FrmFrameData[][]; // 6 entries; .FRx files fill only one
};
export type SetFile = {
  name: string; // original file name, upper-cased, no folders
  prefix: string; code: string; ext: string; // e.g. MF3DCV, AB, FRM | FR0..FR5
  bytes: Uint8Array; frm?: FrmData; error?: string; problems: string[];
};

const NAME_RE = /^(.+?)([A-Z]{2})\.(FRM|FR[0-5])$/i;

export function splitName(name: string): { prefix: string; code: string; ext: string } | null {
  const base = (name.split(/[/\\]/).pop() ?? name).toUpperCase();
  const m = NAME_RE.exec(base);
  if (!m) return null;
  return { prefix: m[1]!, code: m[2]!, ext: m[3]! };
}

export function decodeFrm(bytes: Uint8Array): FrmData {
  if (bytes.byteLength < 62) throw new Error("shorter than the 62-byte FRM header");
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = v.getUint32(0), fps = v.getUint16(4), actionFrame = v.getUint16(6), fpd = v.getUint16(8);
  if (fpd < 1 || fpd > 255) throw new Error(`impossible frame count ${fpd}`);
  const shiftX: number[] = [], shiftY: number[] = [], dirOffsets: number[] = [];
  for (let i = 0; i < 6; i++) { shiftX.push(v.getInt16(10 + i * 2)); shiftY.push(v.getInt16(22 + i * 2)); dirOffsets.push(v.getUint32(34 + i * 4)); }
  const dataSize = v.getUint32(58);
  const directions: FrmFrameData[][] = [];
  const seen = new Map<number, number>();
  for (let d = 0; d < 6; d++) {
    const off = dirOffsets[d]!;
    if (seen.has(off)) { directions.push(directions[seen.get(off)!]!); continue; }
    seen.set(off, d);
    let p = 62 + off; const frames: FrmFrameData[] = [];
    for (let f = 0; f < fpd; f++) {
      if (p + 12 > bytes.byteLength) { if (d > 0 && f === 0) break; throw new Error(`truncated at facing ${d} frame ${f}`); }
      const width = v.getUint16(p), height = v.getUint16(p + 2), size = v.getUint32(p + 4);
      const offsetX = v.getInt16(p + 8), offsetY = v.getInt16(p + 10);
      if (width * height !== size) throw new Error(`facing ${d} frame ${f}: size ${size} is not ${width}x${height}`);
      if (p + 12 + size > bytes.byteLength) throw new Error(`facing ${d} frame ${f} is cut short`);
      frames.push({ width, height, offsetX, offsetY, pixels: bytes.subarray(p + 12, p + 12 + size) });
      p += 12 + size;
    }
    directions.push(frames);
  }
  return { version, fps, actionFrame, framesPerDirection: fpd, shiftX, shiftY, dirOffsets, dataSize, directions };
}

export function encodeFrm(d: Omit<FrmData, "dirOffsets" | "dataSize">, single = false): Uint8Array {
  const chunks: Uint8Array[] = []; const offs: number[] = []; let run = 0;
  for (let dir = 0; dir < 6; dir++) {
    if (single && dir > 0) { offs.push(0); continue; }
    offs.push(run);
    for (const fr of d.directions[dir] ?? []) {
      const b = new Uint8Array(12 + fr.pixels.byteLength); const v = new DataView(b.buffer);
      v.setUint16(0, fr.width); v.setUint16(2, fr.height); v.setUint32(4, fr.width * fr.height); v.setInt16(8, fr.offsetX); v.setInt16(10, fr.offsetY);
      b.set(fr.pixels, 12); chunks.push(b); run += b.byteLength;
    }
  }
  const out = new Uint8Array(62 + run); const v = new DataView(out.buffer);
  v.setUint32(0, d.version || 4); v.setUint16(4, d.fps); v.setUint16(6, d.actionFrame); v.setUint16(8, d.framesPerDirection);
  for (let i = 0; i < 6; i++) { v.setInt16(10 + i * 2, d.shiftX[i] ?? 0); v.setInt16(22 + i * 2, d.shiftY[i] ?? 0); v.setUint32(34 + i * 4, offs[i]!); }
  v.setUint32(58, run);
  let at = 62; for (const c of chunks) { out.set(c, at); at += c.byteLength; }
  return out;
}

export function checkFrm(f: SetFile): string[] {
  const p: string[] = [];
  if (!f.frm) return [f.error ?? "not decoded"];
  const d = f.frm;
  if (d.version !== 4) p.push(`version ${d.version} (expected 4)`);
  if (62 + d.dataSize !== f.bytes.byteLength) p.push(`data size field ${d.dataSize} but file has ${f.bytes.byteLength - 62} bytes of frames`);
  const want = f.ext === "FRM" ? 6 : 1;
  const filled = d.directions.filter((x) => x.length > 0).length;
  if (filled < want) p.push(`${filled}/${want} facings`);
  let cyc = 0;
  for (const dir of d.directions) for (const fr of dir) for (let i = 0; i < fr.pixels.length; i++) if (fr.pixels[i]! >= 228) cyc++;
  if (cyc) p.push(`${cyc} pixels use colour-cycling palette indices 228-255`);
  if (!codeInfo(f.code)) p.push(`${f.code} is not a Fallout 2 critter animation code`);
  return p;
}

export function makeSetFile(name: string, bytes: Uint8Array): SetFile | null {
  const parts = splitName(name);
  if (!parts) return null;
  const upper = (name.split(/[/\\]/).pop() ?? name).toUpperCase();
  const f: SetFile = { name: upper, ...parts, bytes, problems: [] };
  try { f.frm = decodeFrm(bytes); } catch (e) { f.error = (e as Error).message; }
  f.problems = checkFrm(f);
  return f;
}

export type ImportResult = { files: SetFile[]; ignored: string[] };

export async function importToSet(inputs: { name: string; bytes: Uint8Array }[]): Promise<ImportResult> {
  const files: SetFile[] = []; const ignored: string[] = [];
  const visit = (name: string, bytes: Uint8Array) => {
    if (name.toLowerCase().endsWith(".zip") || (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3)) {
      const z = unzipSync(bytes);
      for (const [p, b] of Object.entries(z)) if (!p.endsWith("/")) visit(p, b);
      return;
    }
    const f = makeSetFile(name, bytes);
    if (f) files.push(f); else ignored.push(name);
  };
  for (const i of inputs) visit(i.name, i.bytes);
  return { files, ignored };
}

/** merge into an existing set: same file name replaces, everything else is kept */
export function mergeSets(a: SetFile[], b: SetFile[]): SetFile[] {
  const m = new Map(a.map((f) => [f.name, f]));
  for (const f of b) m.set(f.name, f);
  return [...m.values()].sort((x, y) => x.name.localeCompare(y.name));
}

/** A view used for previews: .FRM directly, or the six .FR0-.FR5 of one prefix+code joined together */
export function combinedView(files: SetFile[], prefix: string, code: string): FrmData | null {
  const full = files.find((f) => f.prefix === prefix && f.code === code && f.ext === "FRM" && f.frm);
  if (full) return full.frm!;
  const parts = files.filter((f) => f.prefix === prefix && f.code === code && f.ext.startsWith("FR") && f.ext !== "FRM" && f.frm);
  if (!parts.length) return null;
  const base = parts[0]!.frm!;
  const directions: FrmFrameData[][] = [[], [], [], [], [], []];
  const shiftX = [0, 0, 0, 0, 0, 0], shiftY = [0, 0, 0, 0, 0, 0];
  for (const part of parts) {
    const d = Number(part.ext[2]);
    const frm = part.frm!;
    const x = frm.shiftX[d]!;
    const y = frm.shiftY[d]!;
    // Older Critter Press exports and some editors store the shift in slot 0.
    const shiftSlot = x || y ? d : 0;
    directions[d] = frm.directions[d]?.length ? frm.directions[d]! : frm.directions[0] ?? [];
    shiftX[d] = frm.shiftX[shiftSlot]!;
    shiftY[d] = frm.shiftY[shiftSlot]!;
  }
  return { ...base, shiftX, shiftY, directions, dirOffsets: [], dataSize: 0 };
}

export function splitToFrx(f: SetFile): SetFile[] {
  if (!f.frm || f.ext !== "FRM") return [];
  const frm = f.frm;
  if (frm.directions.some((track) => track.length !== frm.framesPerDirection)) return [];
  return frm.directions.map((track, d) => {
    // All slots share the same frame data in a split file. Keep the origin
    // available to editors that read slot 0 and CE when it reads rotation d.
    const shiftX = Array<number>(6).fill(frm.shiftX[d]!);
    const shiftY = Array<number>(6).fill(frm.shiftY[d]!);
    const bytes = encodeFrm({ ...frm, shiftX, shiftY, directions: [track] }, true);
    return makeSetFile(`${f.prefix}${f.code}.FR${d}`, bytes)!;
  });
}

export function joinFrx(files: SetFile[], prefix: string, code: string): SetFile | null {
  const parts = files.filter((f) => f.prefix === prefix && f.code === code && f.ext !== "FRM");
  if (parts.length !== 6 || new Set(parts.map((f) => f.ext)).size !== 6) return null;
  const v = combinedView(parts, prefix, code);
  if (!v || v.directions.some((d) => d.length !== v.framesPerDirection)) return null;
  for (const part of parts) {
    const frm = part.frm;
    if (!frm || frm.version !== v.version || frm.fps !== v.fps ||
        frm.actionFrame !== v.actionFrame || frm.framesPerDirection !== v.framesPerDirection) return null;
  }
  return makeSetFile(`${prefix}${code}.FRM`, encodeFrm(v));
}

export function report(files: SetFile[]): string {
  const lines = [`Critter Press set report`, `${files.length} files`, ""];
  for (const f of files) {
    const i = codeInfo(f.code);
    const d = f.frm;
    lines.push(`${f.name.padEnd(14)} ${(i?.name ?? "?").padEnd(32)} ${d ? `${d.framesPerDirection} fr/dir, ${d.fps} fps, ${f.bytes.byteLength} bytes` : "unreadable"}  ${f.problems.length ? "PROBLEMS: " + f.problems.join("; ") : "ok"}`);
  }
  return lines.join("\n") + "\n";
}

export function exportZip(files: SetFile[], extra: Record<string, string> = {}): Uint8Array {
  const out: Record<string, Uint8Array> = {};
  for (const f of files) out[f.name] = f.bytes; // byte-for-byte, nothing re-encoded
  out["SET_REPORT.txt"] = strToU8(report(files));
  for (const [k, v] of Object.entries(extra)) out[k] = strToU8(v);
  return zipSync(out, { level: 6 });
}
