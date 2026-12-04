import { zipSync, strToU8 } from "fflate";
import type { StudioActionState } from "@/components/fallout2-studio-shell";
import { DIRECTIONS } from "@/data/catalog";
import { encodeFrm, imageSourceToFrame, scaleFrmNearest, type FrmFrame, type ParsedFrm } from "@/lib/frm";
import {
  FALLOUT2_DIRECTIONS,
  FALLOUT2_HD_STANDARD,
  formatFallout2Filename,
  sanitizeCritterPrefix,
  type Fallout2ActionKey,
  type Fallout2Direction,
} from "@/lib/fallout2-hd";
import { loadColorPal } from "@/lib/palette";
import type { SlotArt } from "@/lib/raster";

export interface ExportSlotData {
  frames: string[];
}

export type CharacterExportMap = Partial<
  Record<Fallout2ActionKey, Partial<Record<Fallout2Direction, ExportSlotData>>>
>;

export interface ExportFallout2ZipOptions {
  baseCode6Char: string;
  actions: CharacterExportMap;
  backgroundMode?: "transparent" | "blue";
}

export function slotsToFalloutExport(slots: Record<string, SlotArt | null>): CharacterExportMap {
  const byCode = new Map<string, Fallout2ActionKey>(
    Object.entries(FALLOUT2_HD_STANDARD.actionCodes).map(([key, code]) => [code, key as Fallout2ActionKey]),
  );
  const actions: CharacterExportMap = {};
  for (const [code, art] of Object.entries(slots)) {
    if (!art) continue;
    const action = byCode.get(code);
    if (!action) continue;
    const dirMap: Partial<Record<Fallout2Direction, ExportSlotData>> = {};
    FALLOUT2_DIRECTIONS.forEach((direction) => {
      const stored = art.facingFrames?.[direction]?.filter(Boolean);
      if (stored?.length) dirMap[direction] = { frames: stored };
    });
    if (Object.keys(dirMap).length === 0 && art.directions.length === DIRECTIONS.length) {
      DIRECTIONS.forEach((direction, index) => {
        const still = art.directions[index];
        if (!still) return;
        dirMap[direction] = {
          frames: direction === "SE" && art.frames.length > 1 ? art.frames : [still],
        };
      });
    } else if (Object.keys(dirMap).length === 0 && art.frames.length > 0) {
      dirMap.SE = { frames: art.frames };
    }
    if (Object.keys(dirMap).length > 0) actions[action] = dirMap;
  }
  return actions;
}

export async function exportFallout2SpriteZip(
  options: ExportFallout2ZipOptions,
): Promise<{ fileCount: number; zipFilename: string; blob: Blob }> {
  const bytes = await buildFallout2ExportZip({
    critterName: options.baseCode6Char,
    actions: Object.fromEntries(
      Object.entries(options.actions).map(([key, dirMap]) => [
        key,
        {
          directions: Object.fromEntries(
            Object.entries(dirMap ?? {}).map(([dir, slot]) => [dir, slot?.frames ?? []]),
          ),
        },
      ]),
    ) as Partial<Record<Fallout2ActionKey, StudioActionState>>,
    hdScale: false,
    onlyCompleted: false,
  });
  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: "application/zip",
  });
  return { fileCount: 1, zipFilename: `${options.baseCode6Char}_FO2.zip`, blob };
}

export async function buildFallout2ExportZip(options: {
  critterName: string;
  actions: Partial<Record<Fallout2ActionKey, StudioActionState>>;
  hdScale?: boolean;
  onlyCompleted?: boolean;
  fps?: number;
}): Promise<Uint8Array> {
  await loadColorPal();
  const prefix = sanitizeCritterPrefix(options.critterName);
  const files: Record<string, Uint8Array> = {};
  const manifest: string[] = [
    `Fallout 2 FRM export`,
    `Base code: ${prefix}`,
    `HD scale: ${options.hdScale ? "2x nearest-neighbor" : "original / 1x"}`,
    `Palette: color.pal (index 0 transparent, indices 229-254 never written)`,
    `Generated: ${new Date().toISOString()}`,
    "------------------------------------------------------------",
  ];
  const skipped: string[] = [];
  let fileCount = 0;

  for (const action of Object.keys(FALLOUT2_HD_STANDARD.actionCodes) as Fallout2ActionKey[]) {
    const state = options.actions[action];
    if (!state) continue;
    const code = FALLOUT2_HD_STANDARD.actionCodes[action];
    const filled = FALLOUT2_DIRECTIONS.filter((dir) => (state.directions[dir]?.length ?? 0) > 0 || (state.frm?.directions[dir]?.length ?? 0) > 0);
    if (filled.length === 0) continue;
    if (options.onlyCompleted && filled.length < 6) {
      skipped.push(`${prefix}${code}.FRM — only ${filled.length}/6 facings, skipped because "only completed" was on`);
      continue;
    }
    const framesPerDirection = Math.max(
      1,
      state.frm?.framesPerDirection ?? 0,
      ...FALLOUT2_DIRECTIONS.map((dir) => state.frm?.directions[dir]?.length ?? state.directions[dir]?.length ?? 0),
    );
    const directions = {} as Record<Fallout2Direction, FrmFrame[]>;
    for (const dir of FALLOUT2_DIRECTIONS) {
      if (state.frm?.directions[dir]?.length) {
        directions[dir] = state.frm.directions[dir]!;
        continue;
      }
      const urls = state.directions[dir] ?? [];
      if (!urls.length) {
        directions[dir] = [];
        if (!options.onlyCompleted) skipped.push(`${prefix}${code}.FRM ${dir} — missing, wrote a blank facing`);
        continue;
      }
      const built: FrmFrame[] = [];
      for (const url of urls) built.push(await imageSourceToFrame(url));
      directions[dir] = built;
    }
    let parsed: ParsedFrm = {
      fileName: `${prefix}${code}.FRM`,
      prefix,
      actionCode: code,
      version: state.frm?.version ?? 4,
      fps: state.frm?.fps ?? options.fps ?? FALLOUT2_HD_STANDARD.defaultFps ?? 10,
      actionFrame: state.frm?.actionFrame ?? 0,
      framesPerDirection,
      shiftX: state.frm?.shiftX ?? [0, 0, 0, 0, 0, 0],
      shiftY: state.frm?.shiftY ?? [0, 0, 0, 0, 0, 0],
      directions,
    };
    if (options.hdScale) parsed = scaleFrmNearest(parsed, 2);
    const bytes = encodeFrm(parsed);
    const path = `${prefix}${code}.FRM`;
    files[path] = bytes;
    manifest.push(
      `${path}  version ${parsed.version}  fps ${parsed.fps}  frames/dir ${parsed.framesPerDirection}  bytes ${bytes.byteLength}`,
    );
    fileCount += 1;
    void formatFallout2Filename;
  }

  if (fileCount === 0) throw new Error("No sprite frames available to export.");
  files["manifest.txt"] = strToU8(manifest.join("\n") + "\n");
  files["SKIPPED.txt"] = strToU8(skipped.length ? skipped.join("\n") + "\n" : "none\n");
  return zipSync(files);
}
