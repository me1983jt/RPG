import {
  FALLOUT2_DIRECTIONS,
  FALLOUT2_HD_STANDARD,
  type Fallout2Direction,
} from "@/lib/fallout2-hd";
import { parseFrm, parsedFrmToDataUrls } from "@/lib/frm";
import { loadColorPal } from "@/lib/palette";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function normalizeCellToFallout2(sourceCanvas: HTMLCanvasElement, stripBlueBg = true): string {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const ctx = sourceCanvas.getContext("2d");
  if (!ctx) throw new Error("Could not read that sprite cell.");
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];

      const isBlueKey = stripBlueBg && b > 140 && b - r > 90 && b - g > 90;
      if (isBlueKey || d[i + 3] < 20) {
        d[i + 3] = 0;
      } else {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const { cellWidth, cellHeight, anchorX, anchorY } = FALLOUT2_HD_STANDARD;
  const out = document.createElement("canvas");
  out.width = cellWidth;
  out.height = cellHeight;
  const outCtx = out.getContext("2d")!;
  outCtx.imageSmoothingEnabled = false;

  if (maxX >= minX && maxY >= minY) {
    const trimW = maxX - minX + 1;
    const trimH = maxY - minY + 1;
    const scale = Math.min((cellWidth * 0.82) / trimW, (cellHeight * 0.86) / trimH);
    const destW = Math.round(trimW * scale);
    const destH = Math.round(trimH * scale);
    const destX = Math.round(anchorX - destW / 2);
    const destY = Math.round(anchorY - destH);

    outCtx.drawImage(sourceCanvas, minX, minY, trimW, trimH, destX, destY, destW, destH);
  }

  return out.toDataURL("image/png");
}

export async function importLocalSpriteSheet(params: {
  file: File;
  columns: number;
  rows: number;
  stripBlueBg?: boolean;
}): Promise<string[][]> {
  const { file, columns, rows, stripBlueBg = true } = params;
  const dataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(dataUrl);

  const cellW = Math.floor(img.width / Math.max(1, columns));
  const cellH = Math.floor(img.height / Math.max(1, rows));
  const result: string[][] = [];

  for (let r = 0; r < rows; r++) {
    const rowFrames: string[] = [];
    for (let c = 0; c < columns; c++) {
      const cellCanvas = document.createElement("canvas");
      cellCanvas.width = cellW;
      cellCanvas.height = cellH;
      const ctx = cellCanvas.getContext("2d");
      if (!ctx) throw new Error("Could not slice that sprite sheet.");
      ctx.drawImage(img, c * cellW, r * cellH, cellW, cellH, 0, 0, cellW, cellH);
      rowFrames.push(normalizeCellToFallout2(cellCanvas, stripBlueBg));
    }
    result.push(rowFrames);
  }

  return result;
}

export async function importIndividualFrameFiles(
  files: FileList | File[],
  stripBlueBg = true
): Promise<string[]> {
  const sorted = Array.from(files).sort((a, b) => a.name.localeCompare(b.name));
  const frames: string[] = [];

  for (const file of sorted) {
    const dataUrl = await readFileAsDataUrl(file);
    const img = await loadImage(dataUrl);
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("Could not read that frame file.");
    ctx.drawImage(img, 0, 0);
    frames.push(normalizeCellToFallout2(c, stripBlueBg));
  }

  return frames;
}

export function mapSheetToDirections(
  grid: string[][],
  layout: "rows-are-directions" | "columns-are-directions"
): Partial<Record<Fallout2Direction, string[]>> {
  const mapped: Partial<Record<Fallout2Direction, string[]>> = {};

  if (layout === "rows-are-directions") {
    FALLOUT2_DIRECTIONS.forEach((dir, idx) => {
      if (grid[idx]?.length) mapped[dir] = grid[idx];
    });
  } else {
    FALLOUT2_DIRECTIONS.forEach((dir, idx) => {
      const frames = grid.map((row) => row[idx]).filter((frame): frame is string => Boolean(frame));
      if (frames.length) mapped[dir] = frames;
    });
  }

  return mapped;
}

/**
 * Decode a real Fallout 2 .FRM with the proven parser and color.pal.
 * Preview frames are PNG data URLs; this does not rescale or requantize the source.
 * Prefer the header Import FRM path when you need byte-identical re-export (it keeps FRM metadata).
 */
export async function importNativeFrmFile(
  file: File,
): Promise<{ fps: number; directions: Partial<Record<Fallout2Direction, string[]>> }> {
  await loadColorPal();
  const parsed = parseFrm(await file.arrayBuffer(), file.name);
  return { fps: parsed.fps, directions: await parsedFrmToDataUrls(parsed) };
}

export const importFallout2FrmFile = importNativeFrmFile;

/** Horizontally flip frames for opposite facings (SE<->SW, E<->W, NE<->NW). */
export async function mirrorFramesHorizontally(frameUrls: string[]): Promise<string[]> {
  const mirrored: string[] = [];
  for (const url of frameUrls) {
    const img = await loadImage(url);
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("Could not mirror that frame.");
    ctx.imageSmoothingEnabled = false;
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0);
    mirrored.push(c.toDataURL("image/png"));
  }
  return mirrored;
}

export const mirrorFrameList = mirrorFramesHorizontally;

/** Shift a frame by dx, dy pixels for boot-to-hex alignment. */
export async function nudgeFramePixels(frameUrl: string, dx: number, dy: number): Promise<string> {
  const img = await loadImage(frameUrl);
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Could not nudge that frame.");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, dx, dy);
  return c.toDataURL("image/png");
}

export const nudgeFrameUrl = nudgeFramePixels;

