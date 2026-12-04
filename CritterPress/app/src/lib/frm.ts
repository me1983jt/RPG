import { FALLOUT2_DIRECTIONS, type Fallout2Direction } from "@/lib/fallout2-hd";
import { getCachedPalette, indicesToRgba, loadColorPal, rgbaToIndices, type Rgb } from "@/lib/palette";

export type FrmFrame = {
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
  pixels: Uint8Array;
};

export type ParsedFrm = {
  fileName: string;
  prefix: string;
  actionCode: string;
  version: number;
  fps: number;
  actionFrame: number;
  framesPerDirection: number;
  shiftX: number[];
  shiftY: number[];
  directions: Record<Fallout2Direction, FrmFrame[]>;
};

const ACTION_RE = /^([A-Z0-9]{1,6})([A-Z]{2})(?:[_-](\d))?(?:\.[A-Z0-9]+)?$/i;

function readU16(view: DataView, offset: number) {
  return view.getUint16(offset, false);
}
function readI16(view: DataView, offset: number) {
  return view.getInt16(offset, false);
}
function readU32(view: DataView, offset: number) {
  return view.getUint32(offset, false);
}
function writeU16(out: number[], value: number) {
  out.push((value >> 8) & 0xff, value & 0xff);
}
function writeI16(out: number[], value: number) {
  const v = value & 0xffff;
  out.push((v >> 8) & 0xff, v & 0xff);
}
function writeU32(out: number[], value: number) {
  out.push((value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff);
}

export function parseFrmFileName(name: string): { prefix: string; actionCode: string; directionIndex: number | null } {
  const base = name.split(/[/\\]/).pop()?.replace(/\s+/g, "") ?? name;
  const match = ACTION_RE.exec(base);
  if (!match) {
    const stripped = base.replace(/\.[^.]+$/, "").toUpperCase();
    return { prefix: stripped.slice(0, 6) || "HMJMPS", actionCode: stripped.slice(6, 8) || "AA", directionIndex: null };
  }
  const dir = match[3] != null ? Number(match[3]) : null;
  return {
    prefix: match[1]!.toUpperCase(),
    actionCode: match[2]!.toUpperCase(),
    directionIndex: dir != null && dir >= 0 && dir <= 5 ? dir : null,
  };
}

export function parseFrm(buffer: ArrayBuffer | Uint8Array, fileName = "sprite.FRM"): ParsedFrm {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.byteLength < 62) throw new Error(`${fileName} is not a Fallout FRM (too short).`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = readU32(view, 0);
  const fps = readU16(view, 4);
  const actionFrame = readU16(view, 6);
  const framesPerDirection = readU16(view, 8);
  if (framesPerDirection < 1 || framesPerDirection > 64) {
    throw new Error(`${fileName} has an impossible frame count (${framesPerDirection}).`);
  }
  const shiftX: number[] = [];
  const shiftY: number[] = [];
  for (let i = 0; i < 6; i += 1) {
    shiftX.push(readI16(view, 10 + i * 2));
    shiftY.push(readI16(view, 22 + i * 2));
  }
  const offsets: number[] = [];
  for (let i = 0; i < 6; i += 1) offsets.push(readU32(view, 34 + i * 4));
  const frameDataSize = readU32(view, 58);
  if (62 + frameDataSize > bytes.byteLength + 16) {
    // some files may have a slightly shorter declared size; still try to parse
  }
  const directions = {
    NE: [],
    E: [],
    SE: [],
    SW: [],
    W: [],
    NW: [],
  } as Record<Fallout2Direction, FrmFrame[]>;

  const { prefix, actionCode, directionIndex } = parseFrmFileName(fileName);

  for (let d = 0; d < 6; d += 1) {
    let pointer = 62 + offsets[d]!;
    const dir = FALLOUT2_DIRECTIONS[d]!;
    for (let f = 0; f < framesPerDirection; f += 1) {
      if (pointer + 12 > bytes.byteLength) {
        if (d > 0 && directions[dir].length === 0) break;
        throw new Error(`${fileName} ended early in ${dir} frame ${f}.`);
      }
      const width = readU16(view, pointer);
      const height = readU16(view, pointer + 2);
      const size = readU32(view, pointer + 4);
      const offsetX = readI16(view, pointer + 8);
      const offsetY = readI16(view, pointer + 10);
      pointer += 12;
      if (width * height !== size) {
        throw new Error(`${fileName} ${dir} frame ${f} size does not match width×height.`);
      }
      if (pointer + size > bytes.byteLength) {
        throw new Error(`${fileName} ${dir} frame ${f} is truncated.`);
      }
      const pixels = bytes.slice(pointer, pointer + size);
      pointer += size;
      if (width === 0 || height === 0) continue;
      directions[dir].push({ width, height, offsetX, offsetY, pixels });
    }
  }

  if (directionIndex != null) {
    const only = FALLOUT2_DIRECTIONS[directionIndex]!;
    const kept = directions[only];
    for (const dir of FALLOUT2_DIRECTIONS) {
      if (dir !== only) directions[dir] = [];
    }
    directions[only] = kept;
  }

  return {
    fileName,
    prefix,
    actionCode,
    version,
    fps,
    actionFrame,
    framesPerDirection,
    shiftX,
    shiftY,
    directions,
  };
}

export function encodeFrm(parsed: Omit<ParsedFrm, "fileName" | "prefix" | "actionCode"> & { fileName?: string; prefix?: string; actionCode?: string }): Uint8Array {
  const framesPerDirection = Math.max(
    1,
    ...FALLOUT2_DIRECTIONS.map((dir) => parsed.directions[dir]?.length ?? 0),
    parsed.framesPerDirection || 0,
  );
  const chunks: Uint8Array[] = [];
  const offsets = [0, 0, 0, 0, 0, 0];
  let running = 0;
  for (let d = 0; d < 6; d += 1) {
    offsets[d] = running;
    const dir = FALLOUT2_DIRECTIONS[d]!;
    const list = parsed.directions[dir] ?? [];
    for (let f = 0; f < framesPerDirection; f += 1) {
      const frame = list[f] ?? emptyFrame();
      const size = frame.width * frame.height;
      if (frame.pixels.byteLength !== size) {
        throw new Error(`Frame ${dir} #${f} pixel count does not match width×height.`);
      }
      const head: number[] = [];
      writeU16(head, frame.width);
      writeU16(head, frame.height);
      writeU32(head, size);
      writeI16(head, frame.offsetX);
      writeI16(head, frame.offsetY);
      const block = new Uint8Array(12 + size);
      block.set(head, 0);
      block.set(frame.pixels, 12);
      chunks.push(block);
      running += block.byteLength;
    }
  }
  const header: number[] = [];
  writeU32(header, parsed.version || 4);
  writeU16(header, parsed.fps || 0);
  writeU16(header, parsed.actionFrame || 0);
  writeU16(header, framesPerDirection);
  for (let i = 0; i < 6; i += 1) writeI16(header, parsed.shiftX[i] ?? 0);
  for (let i = 0; i < 6; i += 1) writeI16(header, parsed.shiftY[i] ?? 0);
  for (let i = 0; i < 6; i += 1) writeU32(header, offsets[i]!);
  writeU32(header, running);
  const out = new Uint8Array(62 + running);
  out.set(header, 0);
  let at = 62;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

function emptyFrame(): FrmFrame {
  return { width: 1, height: 1, offsetX: 0, offsetY: 0, pixels: new Uint8Array([0]) };
}

export function scaleFrmNearest(parsed: ParsedFrm, scale: number): ParsedFrm {
  if (scale === 1) return parsed;
  const directions = {} as Record<Fallout2Direction, FrmFrame[]>;
  for (const dir of FALLOUT2_DIRECTIONS) {
    directions[dir] = (parsed.directions[dir] ?? []).map((frame) => scaleFrameNearest(frame, scale));
  }
  return {
    ...parsed,
    shiftX: parsed.shiftX.map((v) => v * scale),
    shiftY: parsed.shiftY.map((v) => v * scale),
    directions,
  };
}

function scaleFrameNearest(frame: FrmFrame, scale: number): FrmFrame {
  const width = Math.max(1, frame.width * scale);
  const height = Math.max(1, frame.height * scale);
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const sy = Math.min(frame.height - 1, Math.floor(y / scale));
    for (let x = 0; x < width; x += 1) {
      const sx = Math.min(frame.width - 1, Math.floor(x / scale));
      pixels[y * width + x] = frame.pixels[sy * frame.width + sx]!;
    }
  }
  return {
    width,
    height,
    offsetX: frame.offsetX * scale,
    offsetY: frame.offsetY * scale,
    pixels,
  };
}

export function frmFrameToDataUrl(frame: FrmFrame, pal?: Rgb[]): string {
  const palette = pal ?? getCachedPalette();
  const canvas = document.createElement("canvas");
  canvas.width = frame.width;
  canvas.height = frame.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not draw an FRM frame.");
  const image = ctx.createImageData(frame.width, frame.height);
  image.data.set(indicesToRgba(frame.pixels, palette));
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

export async function parsedFrmToDataUrls(parsed: ParsedFrm): Promise<Record<Fallout2Direction, string[]>> {
  const pal = await loadColorPal();
  const out = {} as Record<Fallout2Direction, string[]>;
  for (const dir of FALLOUT2_DIRECTIONS) {
    out[dir] = (parsed.directions[dir] ?? []).map((frame) => frmFrameToDataUrl(frame, pal));
  }
  return out;
}

export async function imageSourceToFrame(src: string, pal?: Rgb[]): Promise<FrmFrame> {
  const palette = pal ?? (await loadColorPal());
  const img = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Could not read a sprite frame.");
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, img.width, img.height);
  const bounds = opaqueBounds(data, img.width, img.height);
  if (!bounds) return emptyFrame();
  const width = bounds.right - bounds.left + 1;
  const height = bounds.bottom - bounds.top + 1;
  const cropped = ctx.getImageData(bounds.left, bounds.top, width, height);
  return {
    width,
    height,
    offsetX: 0,
    offsetY: 0,
    pixels: rgbaToIndices(cropped.data, palette),
  };
}

function opaqueBounds(data: Uint8ClampedArray, width: number, height: number) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3]! < 128) continue;
      if (x < left) left = x;
      if (y < top) top = y;
      if (x > right) right = x;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) return null;
  return { left, top, right, bottom };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read a sprite frame."));
    img.src = src;
  });
}

export function frmBytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

export function compareParsed(a: ParsedFrm, b: ParsedFrm) {
  const issues: string[] = [];
  if (a.fps !== b.fps) issues.push(`fps ${a.fps} vs ${b.fps}`);
  if (a.actionFrame !== b.actionFrame) issues.push(`actionFrame ${a.actionFrame} vs ${b.actionFrame}`);
  if (a.framesPerDirection !== b.framesPerDirection) issues.push(`frames ${a.framesPerDirection} vs ${b.framesPerDirection}`);
  if (a.shiftX.join() !== b.shiftX.join()) issues.push("shiftX differs");
  if (a.shiftY.join() !== b.shiftY.join()) issues.push("shiftY differs");
  for (const dir of FALLOUT2_DIRECTIONS) {
    const left = a.directions[dir] ?? [];
    const right = b.directions[dir] ?? [];
    if (left.length !== right.length) {
      issues.push(`${dir} frame count ${left.length} vs ${right.length}`);
      continue;
    }
    left.forEach((frame, i) => {
      const other = right[i]!;
      if (frame.width !== other.width || frame.height !== other.height) {
        issues.push(`${dir} f${i} size ${frame.width}x${frame.height} vs ${other.width}x${other.height}`);
      }
      if (frame.offsetX !== other.offsetX || frame.offsetY !== other.offsetY) {
        issues.push(`${dir} f${i} offset ${frame.offsetX},${frame.offsetY} vs ${other.offsetX},${other.offsetY}`);
      }
      if (!frmBytesEqual(frame.pixels, other.pixels)) issues.push(`${dir} f${i} pixels differ`);
    });
  }
  return issues;
}
