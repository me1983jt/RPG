import { unzipSync } from "fflate";
import { FALLOUT2_DIRECTIONS, FALLOUT2_HD_STANDARD, type Fallout2ActionKey, type Fallout2Direction } from "@/lib/fallout2-hd";
import { parseFrm, parsedFrmToDataUrls, type ParsedFrm } from "@/lib/frm";
import { loadColorPal } from "@/lib/palette";
import type { SlotArt } from "@/lib/raster";

function actionFromCode(code: string): Fallout2ActionKey | null {
  const entry = Object.entries(FALLOUT2_HD_STANDARD.actionCodes).find(([, value]) => value === code);
  return entry ? (entry[0] as Fallout2ActionKey) : null;
}

async function fileToParsed(file: File): Promise<ParsedFrm[]> {
  const name = file.name;
  const buf = new Uint8Array(await file.arrayBuffer());
  if (name.toLowerCase().endsWith(".zip") || (buf[0] === 0x50 && buf[1] === 0x4b)) {
    const unzipped = unzipSync(buf);
    const out: ParsedFrm[] = [];
    for (const [path, data] of Object.entries(unzipped)) {
      if (!path.toLowerCase().endsWith(".frm")) continue;
      out.push(parseFrm(data, path.split("/").pop() ?? path));
    }
    if (!out.length) throw new Error(`${name} has no .FRM files.`);
    return out;
  }
  return [parseFrm(buf, name)];
}

function mergeParsed(into: ParsedFrm, extra: ParsedFrm): ParsedFrm {
  const directions = { ...into.directions };
  for (const dir of FALLOUT2_DIRECTIONS) {
    if (extra.directions[dir]?.length) directions[dir] = extra.directions[dir];
  }
  return { ...into, directions, framesPerDirection: Math.max(into.framesPerDirection, extra.framesPerDirection) };
}

export async function importFrmFiles(files: File[]): Promise<{ prefix: string; slots: Record<string, SlotArt>; notes: string[] }> {
  await loadColorPal();
  const grouped = new Map<string, ParsedFrm>();
  const notes: string[] = [];
  let prefix = "";
  for (const file of files) {
    const parsedList = await fileToParsed(file);
    for (const parsed of parsedList) {
      prefix = prefix || parsed.prefix;
      const key = parsed.actionCode;
      const existing = grouped.get(key);
      grouped.set(key, existing ? mergeParsed(existing, parsed) : parsed);
    }
  }
  const slots: Record<string, SlotArt> = {};
  for (const [code, parsed] of grouped) {
    const urls = await parsedFrmToDataUrls(parsed);
    const se = urls.SE.length ? urls.SE : (urls[FALLOUT2_DIRECTIONS.find((dir) => urls[dir].length)!] ?? []);
    const directions = FALLOUT2_DIRECTIONS.map((dir) => urls[dir][0] ?? "");
    slots[code] = {
      poster: se[0] ?? directions.find(Boolean) ?? "",
      frames: se,
      directions,
      facingFrames: urls,
      frm: {
        version: parsed.version,
        fps: parsed.fps,
        actionFrame: parsed.actionFrame,
        framesPerDirection: parsed.framesPerDirection,
        shiftX: parsed.shiftX,
        shiftY: parsed.shiftY,
        directions: parsed.directions,
      },
    };
    const named = actionFromCode(code);
    const filled = FALLOUT2_DIRECTIONS.filter((dir) => (parsed.directions[dir] ?? []).length > 0).length;
    notes.push(`${parsed.prefix}${code}.FRM${named ? ` (${named})` : ""} — ${filled}/6 facings, ${parsed.framesPerDirection} frames, ${parsed.fps} fps`);
  }
  return { prefix, slots, notes };
}
