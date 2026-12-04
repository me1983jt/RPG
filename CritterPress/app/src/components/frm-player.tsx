import { useEffect, useRef } from "react";
import type { FrmData } from "@/lib/frm-set";
import { getCachedPalette } from "@/lib/palette";

const DIRS = ["NE", "E", "SE", "SW", "W", "NW"];
/** Plays an FRM decoded straight from its bytes: six facings side by side, at the file's own fps. */
export function FrmPlayer({ frm, scale = 3 }: { frm: FrmData | null; scale?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv || !frm) return;
    let pal: ReturnType<typeof getCachedPalette>;
    try { pal = getCachedPalette(); } catch { return; }
    const cw = Math.max(1, ...frm.directions.flat().map((f) => f.width)) + 6;
    const ch = Math.max(1, ...frm.directions.flat().map((f) => f.height)) + 16;
    cv.width = cw * 6; cv.height = ch;
    const ctx = cv.getContext("2d")!;
    const tiles = frm.directions.map((dir) => dir.map((f) => {
      const img = new ImageData(f.width, f.height);
      for (let i = 0; i < f.pixels.length; i++) { const p = f.pixels[i]!; if (!p) continue; const c = pal[p]!; img.data.set([c[0], c[1], c[2], 255], i * 4); }
      return img;
    }));
    let frame = 0;
    const draw = () => {
      ctx.fillStyle = "#5f5a50"; ctx.fillRect(0, 0, cv.width, cv.height);
      tiles.forEach((dir, d) => {
        if (!dir.length) return;
        const img = dir[frame % dir.length]!; const f = frm.directions[d]![frame % dir.length]!;
        const ax = d * cw + Math.floor(cw / 2), ay = ch - 14;
        ctx.putImageData(img, ax - Math.floor(f.width / 2) + (frm.shiftX[d] ?? 0), ay - f.height + 1 + (frm.shiftY[d] ?? 0));
        ctx.fillStyle = "#e6dcc4"; ctx.font = "9px monospace"; ctx.fillText(DIRS[d]!, d * cw + 2, ch - 2);
      });
      frame++;
    };
    draw();
    const t = window.setInterval(draw, 1000 / Math.max(1, frm.fps || 10));
    return () => window.clearInterval(t);
  }, [frm]);
  return <canvas ref={ref} style={{ imageRendering: "pixelated", width: "100%", maxHeight: "100%", objectFit: "contain" }} aria-label="FRM preview decoded from the file" />;
}
