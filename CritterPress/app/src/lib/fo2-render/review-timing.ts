export const UNARMED_REVIEW_CODES = [
  "AA", "AB", "AT", "AK", "AL", "AN", "AO", "AP", "AQ", "AR", "AS", "AE", "CH", "CJ", "BA", "BB", "RA", "RB",
] as const;

export type ActionTiming = {
  fps: number;
  frames: number;
  action_frame: number;
  offsets: [number, number][][];
};

const skeletonUrls = import.meta.glob("../../../../skeleton-frms/MFSKEL*.FRM", {
  eager: true, query: "?url", import: "default",
}) as Record<string, string>;

export function readSkeletonTiming(bytes: ArrayBuffer): ActionTiming {
  const view = new DataView(bytes);
  if (view.byteLength < 62 || view.getUint32(0) !== 4
      || view.getUint32(58) !== view.byteLength - 62) {
    throw new Error("Invalid skeleton FRM header");
  }
  const fps = view.getUint16(4);
  const action_frame = view.getUint16(6);
  const frames = view.getUint16(8);
  if (!frames || action_frame >= frames) throw new Error("Invalid skeleton frame count or action frame");
  const offsets: ActionTiming["offsets"] = [];
  for (let direction = 0; direction < 6; direction++) {
    let pos = 62 + view.getUint32(34 + 4 * direction);
    const track: [number, number][] = [];
    for (let frame = 0; frame < frames; frame++) {
      if (pos + 12 > view.byteLength) throw new Error("Truncated skeleton frame");
      const width = view.getUint16(pos);
      const height = view.getUint16(pos + 2);
      const size = view.getUint32(pos + 4);
      if (!width || !height || size !== width * height || pos + 12 + size > view.byteLength) {
        throw new Error("Invalid skeleton frame dimensions");
      }
      track.push([view.getInt16(pos + 8), view.getInt16(pos + 10)]);
      pos += 12 + size;
    }
    offsets.push(track);
  }
  return { fps, frames, action_frame, offsets };
}

export const MAINE_GAME_CODES = Object.keys(skeletonUrls)
  .map((path) => path.slice(-6, -4))
  .sort();

export async function loadReferenceTiming(actions: readonly string[]) {
  const codes = await Promise.all(actions.map(async (code) => {
    const url = skeletonUrls[`../../../../skeleton-frms/MFSKEL${code}.FRM`];
    if (!url) throw new Error(`Missing skeleton reference for ${code}`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Unable to load skeleton reference for ${code}`);
    return [code, readSkeletonTiming(await response.arrayBuffer())] as const;
  }));
  return { codes: Object.fromEntries(codes) };
}
