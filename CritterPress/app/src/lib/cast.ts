import { DIRECTIONS, hasCode, type Anim } from "@/data/catalog";
import { sliceGrid, alignSprites, type SlotArt } from "@/lib/raster";

export type CastMember = {
  id: string;
  title: string;
  slots: Record<string, SlotArt | null>;
  extras: string[];
};

type SheetMeta = {
  code?: string;
  name?: string;
  rows: number;
  cols?: number;
  columns?: number;
  directions?: string[];
};

export function parseSheetName(filename: string): { character: string; code: string } | null {
  const base = filename.replace(/\.[^.]+$/, "").trim();
  const match = base.match(/^(.*?)[_\s-]?([A-Za-z]{2})$/);
  if (!match) return null;
  const character = match[1].replace(/[_\s-]+$/, "").trim();
  const code = match[2].toUpperCase();
  if (character.length < 2 || !hasCode(code)) return null;
  return { character, code };
}

export function sheetDirections(labels: string[], rowFrames: (string | null)[]): string[] {
  const have = new Map<string, string>();
  labels.forEach((label, index) => {
    const frame = rowFrames[index];
    if (frame) have.set(label.toUpperCase(), frame);
  });
  const ordered = DIRECTIONS.flatMap((label) => {
    const frame = have.get(label);
    return frame ? [frame] : [];
  });
  if (ordered.length > 0) return ordered;
  return rowFrames.filter((frame): frame is string => Boolean(frame));
}

export function artFromGrid(grid: (string | null)[][], labels: string[]): SlotArt | null {
  const rowFrames = grid.map((row) => row.find((cell) => cell) ?? null);
  const se = labels.findIndex((label) => label.toUpperCase() === "SE");
  const action = (se >= 0 ? grid[se] : grid[0])?.filter((cell): cell is string => Boolean(cell)) ?? [];
  const directions = sheetDirections(labels, rowFrames);
  const poster = action[0] ?? directions[DIRECTIONS.indexOf("SE")] ?? directions[0];
  if (!poster) return null;
  return {
    poster,
    frames: action.length > 0 ? action : [poster],
    directions,
  };
}

export function animsFor(base: Anim[], extras: string[]): Anim[] {
  const extraAnims = extras
    .filter((code) => !base.some((anim) => anim.code === code))
    .map((code) => ({ code, name: code.toLowerCase(), pose: code }));
  return [...base, ...extraAnims];
}

type ManifestSheet = { code: string; file: string; meta?: string };
type Manifest = { characters: { id: string; title: string; sheets: ManifestSheet[] }[] };

export async function loadCast(): Promise<CastMember[]> {
  const res = await fetch("/library/manifest.json");
  if (!res.ok) return [];
  const manifest = (await res.json()) as Manifest;
  const members: CastMember[] = [];
  for (const character of manifest.characters) {
    const slots: Record<string, SlotArt | null> = {};
    const extras: string[] = [];
    const pending: { code: string; labels: string[]; rows: number; cols: number; flat: (string | null)[] }[] = [];
    for (const sheet of character.sheets) {
      let rows = 6;
      let cols = 1;
      let labels: string[] = [...DIRECTIONS];
      if (sheet.meta) {
        const metaRes = await fetch(sheet.meta);
        if (metaRes.ok) {
          const meta = (await metaRes.json()) as SheetMeta;
          rows = meta.rows;
          cols = meta.cols ?? meta.columns ?? 1;
          if (meta.directions && meta.directions.length === rows) labels = meta.directions;
        }
      }
      const grid = await sliceGrid(sheet.file, rows, cols);
      pending.push({ code: sheet.code.toUpperCase(), labels, rows, cols, flat: grid.flat() });
    }
    const aligned = await alignSprites(pending.flatMap((item) => item.flat));
    let cursor = 0;
    for (const item of pending) {
      const slice = aligned.slice(cursor, cursor + item.flat.length);
      cursor += item.flat.length;
      const lined: (string | null)[][] = [];
      for (let row = 0; row < item.rows; row += 1) lined.push(slice.slice(row * item.cols, (row + 1) * item.cols));
      const art = artFromGrid(lined, item.labels);
      if (!art) continue;
      if (!hasCode(item.code)) extras.push(item.code);
      slots[item.code] = art;
    }
    members.push({ id: character.id, title: character.title, slots, extras });
  }
  return members;
}
