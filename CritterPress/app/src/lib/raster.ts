import { standardizeModernSprite, type Fallout2Direction } from "@/lib/fallout2-hd";
import type { FrmFrame } from "@/lib/frm";
import { saveBlob, saveDataUrl } from "@/lib/save-file";

export type SlotFrmMeta = {
  version: number;
  fps: number;
  actionFrame: number;
  framesPerDirection: number;
  shiftX: number[];
  shiftY: number[];
  directions: Partial<Record<Fallout2Direction, FrmFrame[]>>;
};

export type SlotArt = {
  poster: string;
  frames: string[];
  directions: string[];
  facingFrames?: Partial<Record<Fallout2Direction, string[]>>;
  frm?: SlotFrmMeta;
};

const BG = "#12110e";
const CELL = "#1a1916";
const AMBER = "#e2b340";
const MUTED = "#8d8474";
const INK = "#1a1408";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read that image."));
    img.src = src;
  });
}

export async function shrinkDataUrl(src: string, max: number): Promise<string> {
  const img = await loadImage(src);
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not prepare the image.");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

export async function fileToDataUrl(file: File, max = 1024): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
  return shrinkDataUrl(raw, max);
}

function cornerColor(data: Uint8ClampedArray, width: number, height: number) {
  const points = [0, width - 1, (height - 1) * width, (height - 1) * width + (width - 1)];
  let r = 0;
  let g = 0;
  let b = 0;
  for (const point of points) {
    const i = point * 4;
    r += data[i] ?? 0;
    g += data[i + 1] ?? 0;
    b += data[i + 2] ?? 0;
  }
  return [r / points.length, g / points.length, b / points.length];
}

function isPink(r: number, g: number, b: number) {
  if (r < 110 || b < 70) return false;
  if (g >= r - 12) return false;
  return r > g + 22 && b > g + 6;
}

function isInteriorMagenta(r: number, g: number, b: number) {
  return r > 180 && b > 140 && g < 90 && Math.abs(r - b) < 60;
}

function keyBackground(data: Uint8ClampedArray, width: number, height: number) {
  const [cr, cg, cb] = cornerColor(data, width, height);
  const bg = new Uint8Array(width * height);
  const stack: number[] = [];
  const matches = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    if (isPink(r, g, b)) return true;
    const dist = Math.hypot(r - cr, g - cg, b - cb);
    return dist < 36;
  };
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const index = y * width + x;
    if (bg[index] || !matches(x, y)) return;
    bg[index] = 1;
    stack.push(index);
  };
  for (let x = 0; x < width; x += 1) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    push(0, y);
    push(width - 1, y);
  }
  while (stack.length > 0) {
    const index = stack.pop() ?? 0;
    const x = index % width;
    const y = Math.floor(index / width);
    push(x - 1, y);
    push(x + 1, y);
    push(x, y - 1);
    push(x, y + 1);
  }
  for (let i = 0; i < width * height; i += 1) {
    const p = i * 4;
    const r = data[p] ?? 0;
    const g = data[p + 1] ?? 0;
    const b = data[p + 2] ?? 0;
    if (bg[i] || isInteriorMagenta(r, g, b)) data[p + 3] = 0;
  }
}

function keepLargest(data: Uint8ClampedArray, width: number, height: number) {
  const seen = new Uint8Array(width * height);
  let bestStart = -1;
  let bestCount = 0;
  const stack: number[] = [];
  for (let index = 0; index < width * height; index += 1) {
    if (seen[index] || (data[index * 4 + 3] ?? 0) < 32) continue;
    let count = 0;
    stack.push(index);
    seen[index] = 1;
    while (stack.length > 0) {
      const current = stack.pop() ?? 0;
      count += 1;
      const x = current % width;
      const y = Math.floor(current / width);
      const neighbors = [current - 1, current + 1, current - width, current + width];
      for (const next of neighbors) {
        if (next < 0 || next >= width * height || seen[next]) continue;
        const nx = next % width;
        const ny = Math.floor(next / width);
        if (Math.abs(nx - x) + Math.abs(ny - y) !== 1) continue;
        if ((data[next * 4 + 3] ?? 0) < 32) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    if (count > bestCount) {
      bestCount = count;
      bestStart = index;
    }
  }
  if (bestStart < 0) return;
  seen.fill(0);
  stack.push(bestStart);
  seen[bestStart] = 1;
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  while (stack.length > 0) {
    const current = stack.pop() ?? 0;
    seen[current] = 2;
    const x = current % width;
    const y = Math.floor(current / width);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    const neighbors = [current - 1, current + 1, current - width, current + width];
    for (const next of neighbors) {
      if (next < 0 || next >= width * height || seen[next]) continue;
      const nx = next % width;
      const ny = Math.floor(next / width);
      if (Math.abs(nx - x) + Math.abs(ny - y) !== 1) continue;
      if ((data[next * 4 + 3] ?? 0) < 32) continue;
      seen[next] = 1;
      stack.push(next);
    }
  }
  const pad = Math.round(Math.min(width, height) * 0.12);
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(width - 1, maxX + pad);
  const y1 = Math.min(height - 1, maxY + pad);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      if (seen[index] === 2) continue;
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && (data[index * 4 + 3] ?? 0) >= 32) continue;
      data[index * 4 + 3] = 0;
    }
  }
}

function clearEdgeLines(data: Uint8ClampedArray, width: number, height: number) {
  const lumAt = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return (data[i] ?? 0) + (data[i + 1] ?? 0) + (data[i + 2] ?? 0);
  };
  const alphaAt = (x: number, y: number) => data[(y * width + x) * 4 + 3] ?? 0;
  const rowIsLine = (y: number) => {
    let dark = 0;
    let opaque = 0;
    for (let x = 0; x < width; x += 1) {
      if (alphaAt(x, y) < 20) continue;
      opaque += 1;
      if (lumAt(x, y) < 90) dark += 1;
    }
    return opaque > width * 0.45 && dark > opaque * 0.72;
  };
  const colIsLine = (x: number) => {
    let dark = 0;
    let opaque = 0;
    for (let y = 0; y < height; y += 1) {
      if (alphaAt(x, y) < 20) continue;
      opaque += 1;
      if (lumAt(x, y) < 90) dark += 1;
    }
    return opaque > height * 0.45 && dark > opaque * 0.72;
  };
  const wipeRow = (y: number) => {
    for (let x = 0; x < width; x += 1) data[(y * width + x) * 4 + 3] = 0;
  };
  const wipeCol = (x: number) => {
    for (let y = 0; y < height; y += 1) data[(y * width + x) * 4 + 3] = 0;
  };
  for (let y = 0; y < height; y += 1) {
    if (!rowIsLine(y)) break;
    wipeRow(y);
  }
  for (let y = height - 1; y >= 0; y -= 1) {
    if (!rowIsLine(y)) break;
    wipeRow(y);
  }
  for (let x = 0; x < width; x += 1) {
    if (!colIsLine(x)) break;
    wipeCol(x);
  }
  for (let x = width - 1; x >= 0; x -= 1) {
    if (!colIsLine(x)) break;
    wipeCol(x);
  }
}

export async function keyOut(src: string): Promise<string | null> {
  const img = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  keyBackground(data, canvas.width, canvas.height);
  keepLargest(data, canvas.width, canvas.height);
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) > 24) count += 1;
  if (count < 24) return null;
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

export async function cutSprite(src: string): Promise<string | null> {
  const keyed = await keyOut(src);
  if (!keyed) return null;
  return standardizeModernSprite(keyed);
}

export async function stripPink(src: string): Promise<string> {
  const img = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return src;
  ctx.drawImage(img, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  let hit = 0;
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) < 8) continue;
    if (!isPink(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0)) continue;
    data[i + 3] = 0;
    hit += 1;
  }
  if (hit < 8) return src;
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

const FRAME_W = 128;
const FRAME_H = 160;
const CRITTER_HEIGHT = FRAME_H;

function frameCell(source: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = FRAME_W;
  out.height = FRAME_H;
  const ctx = out.getContext("2d");
  if (!ctx) return source;
  ctx.imageSmoothingEnabled = true;
  const scale = Math.min(FRAME_W / source.width, FRAME_H / source.height);
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  ctx.drawImage(source, Math.round((FRAME_W - width) / 2), FRAME_H - height - 4, width, height);
  return out;
}

function pixelize(source: HTMLCanvasElement): HTMLCanvasElement {
  const scale = Math.min(1, CRITTER_HEIGHT / source.height);
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const ctx = out.getContext("2d", { willReadFrequently: true });
  if (!ctx) return source;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(source, 0, 0, width, height);
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) < 24 || isPink(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0)) {
      data[i + 3] = 0;
      continue;
    }
    data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return out;
}

export async function splitSheet(src: string, rows: number, cols: number, take: number): Promise<(string | null)[]> {
  const img = await loadImage(src);
  const pieces: (string | null)[] = [];
  for (let index = 0; index < take; index += 1) {
    const row = Math.floor(index / cols);
    const col = index % cols;
    const x0 = Math.round((col * img.width) / cols);
    const x1 = Math.round(((col + 1) * img.width) / cols);
    const y0 = Math.round((row * img.height) / rows);
    const y1 = Math.round(((row + 1) * img.height) / rows);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, x1 - x0);
    canvas.height = Math.max(1, y1 - y0);
    canvas.getContext("2d")?.drawImage(img, x0, y0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    pieces.push(await cutSprite(canvas.toDataURL("image/png")));
  }
  return pieces;
}

function alreadyClear(data: Uint8ClampedArray, width: number, height: number) {
  const points = [0, width - 1, (height - 1) * width, (height - 1) * width + (width - 1)];
  return points.every((point) => (data[point * 4 + 3] ?? 0) < 12);
}

function cellPng(source: HTMLCanvasElement): string | null {
  const ctx = source.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const image = ctx.getImageData(0, 0, source.width, source.height);
  const data = image.data;
  if (!alreadyClear(data, source.width, source.height)) {
    keyBackground(data, source.width, source.height);
    ctx.putImageData(image, 0, 0);
  }
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) > 24) count += 1;
  if (count < 8) return null;
  return source.toDataURL("image/png");
}

export async function sliceGrid(src: string, rows: number, cols: number): Promise<(string | null)[][]> {
  const img = await loadImage(src);
  const grid: (string | null)[][] = [];
  for (let row = 0; row < rows; row += 1) {
    const line: (string | null)[] = [];
    for (let col = 0; col < cols; col += 1) {
      const x0 = Math.round((col * img.width) / cols);
      const x1 = Math.round(((col + 1) * img.width) / cols);
      const y0 = Math.round((row * img.height) / rows);
      const y1 = Math.round(((row + 1) * img.height) / rows);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, x1 - x0);
      canvas.height = Math.max(1, y1 - y0);
      canvas.getContext("2d")?.drawImage(img, x0, y0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
      line.push(cellPng(canvas));
    }
    grid.push(line);
  }
  return grid;
}

export async function alignSprites(sources: (string | null)[]): Promise<(string | null)[]> {
  const images = await Promise.all(sources.map(async (src) => (src ? loadImage(src).catch(() => null) : null)));
  let maxW = 1;
  let maxH = 1;
  for (const img of images) {
    if (!img) continue;
    maxW = Math.max(maxW, img.width);
    maxH = Math.max(maxH, img.height);
  }
  return images.map((img) => {
    if (!img) return null;
    const canvas = document.createElement("canvas");
    canvas.width = maxW;
    canvas.height = maxH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, Math.round((maxW - img.width) / 2), maxH - img.height);
    return canvas.toDataURL("image/png");
  });
}

async function srcToBytes(src: string): Promise<Uint8Array> {
  if (src.startsWith("data:")) {
    const b64 = src.split(",")[1] ?? "";
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }
  const res = await fetch(src);
  if (!res.ok) throw new Error("Could not read a frame for export.");
  return new Uint8Array(await res.arrayBuffer());
}

export async function renderPoster(input: {
  title: string;
  cells: { code: string; name: string; src?: string }[];
}): Promise<string> {
  const cols = 10;
  const rows = Math.ceil(input.cells.length / cols);
  const cellW = 150;
  const cellH = 196;
  const pad = 28;
  const titleH = 64;
  const canvas = document.createElement("canvas");
  canvas.width = pad * 2 + cols * cellW;
  canvas.height = pad + titleH + rows * cellH + pad;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not draw the poster.");
  await document.fonts.load("600 36px Barlow Condensed");
  await document.fonts.load("500 22px Barlow Condensed");
  await document.fonts.load("400 14px IBM Plex Mono");
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = AMBER;
  ctx.font = "600 36px Barlow Condensed, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(input.title, pad, pad + 24);
  ctx.fillStyle = MUTED;
  ctx.font = "400 14px IBM Plex Mono, monospace";
  ctx.textAlign = "right";
  ctx.fillText(`${input.cells.length} animations`, canvas.width - pad, pad + 26);

  for (let index = 0; index < input.cells.length; index += 1) {
    const cell = input.cells[index];
    if (!cell) continue;
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = pad + col * cellW;
    const y = pad + titleH + row * cellH;
    ctx.fillStyle = CELL;
    ctx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);
    if (cell.src) {
      try {
        const img = await loadImage(cell.src);
        const box = cellH - 62;
        const scale = Math.min((cellW - 24) / img.width, (box - 8) / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, x + (cellW - w) / 2, y + 8 + box - h, w, h);
      } catch {
        // Leave the cell labeled even if one frame fails.
      }
    }
    ctx.fillStyle = AMBER;
    ctx.font = "500 22px Barlow Condensed, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(cell.code, x + cellW / 2, y + cellH - 30);
    ctx.fillStyle = MUTED;
    ctx.font = "400 13px IBM Plex Mono, monospace";
    ctx.fillText(cell.name, x + cellW / 2, y + cellH - 12);
  }
  ctx.fillStyle = INK;
  return canvas.toDataURL("image/png");
}

export async function renderZip(input: {
  title: string;
  poster: string;
  slots: { code: string; name: string; art: SlotArt }[];
}): Promise<Blob> {
  const { zipSync } = await import("fflate");
  const files: Record<string, Uint8Array> = {
    "sheet.png": await srcToBytes(input.poster),
  };
  const manifest = input.slots.map((slot) => ({
    code: slot.code,
    name: slot.name,
    file: `${slot.code}.png`,
    frames: slot.art.frames.length,
    directions: slot.art.directions.length,
  }));
  files["sheet.json"] = new TextEncoder().encode(JSON.stringify({ title: input.title, animations: manifest }, null, 2));
  for (const slot of input.slots) {
    files[`${slot.code}.png`] = await srcToBytes(slot.art.poster);
    for (let i = 0; i < slot.art.frames.length; i += 1) {
      const frame = slot.art.frames[i];
      if (frame) files[`${slot.code}-f${i}.png`] = await srcToBytes(frame);
    }
    for (let i = 0; i < slot.art.directions.length; i += 1) {
      const frame = slot.art.directions[i];
      if (frame) files[`${slot.code}-d${i}.png`] = await srcToBytes(frame);
    }
  }
  const zipped = zipSync(files);
  const copy = new Uint8Array(zipped.byteLength);
  copy.set(zipped);
  return new Blob([copy], { type: "application/zip" });
}

export function downloadBlob(blob: Blob, filename: string) {
  void saveBlob(blob, filename);
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  void saveDataUrl(dataUrl, filename);
}
