import {
  FALLOUT2_DIRECTIONS,
  FALLOUT2_HD_STANDARD,
  type Fallout2ActionKey,
  type Fallout2Direction,
} from "@/lib/fallout2-hd";

function ensureRoundRect(ctx: CanvasRenderingContext2D) {
  if (typeof (ctx as CanvasRenderingContext2D & { roundRect?: unknown }).roundRect === "function") return;
  Object.defineProperty(ctx, "roundRect", {
    configurable: true,
    value(x: number, y: number, w: number, h: number, r: unknown = 0) {
      const raw = typeof r === "number" ? r : 0;
      const rad = Math.max(0, Math.min(raw, Math.abs(w) / 2, Math.abs(h) / 2));
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    },
  });
}

export type OutfitPreset = "vault" | "leather" | "combat" | "power";
export type WeaponPreset = "unarmed" | "knife" | "pistol" | "rifle";

export interface CritterAppearance {
  outfit: OutfitPreset;
  weapon: WeaponPreset;
  primaryColor: string;
  secondaryColor: string;
  skinColor: string;
}

const ACTION_FRAMES: Record<Fallout2ActionKey, number> = {
  idle: 1,
  walk: 8,
  run: 8,
  dodge: 4,
  hitFront: 4,
  deathBack: 6,
  deathForward: 6,
  punch: 5,
  meleeSwing: 5,
  meleeThrust: 5,
  pistolAim: 3,
  pistolFire: 4,
  rifleAim: 3,
  rifleFire: 4,
};

function shadeHex(hex: string, percent: number): string {
  const clean = hex.replace("#", "");
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 0xff) + Math.round(255 * percent)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + Math.round(255 * percent)));
  const b = Math.min(255, Math.max(0, (num & 0xff) + Math.round(255 * percent)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function drawShadedLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  radius: number,
  baseColor: string,
  outlineHex: string
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const angle = Math.atan2(dy, dx);
  const len = Math.hypot(dx, dy);

  ensureRoundRect(ctx);
  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(angle);

  ctx.fillStyle = outlineHex;
  ctx.beginPath();
  ctx.roundRect(-radius - 1, -radius - 1, len + radius * 2 + 2, radius * 2 + 2, radius + 1);
  ctx.fill();

  ctx.fillStyle = baseColor;
  ctx.beginPath();
  ctx.roundRect(-radius, -radius, len + radius * 2, radius * 2, radius);
  ctx.fill();

  ctx.fillStyle = shadeHex(baseColor, 0.22);
  ctx.beginPath();
  ctx.roundRect(-radius + 1, -radius + 1, len + radius * 2 - 2, Math.max(2, radius * 0.75), radius);
  ctx.fill();

  ctx.fillStyle = shadeHex(baseColor, -0.26);
  ctx.beginPath();
  ctx.roundRect(-radius + 1, radius * 0.25, len + radius * 2 - 2, Math.max(2, radius * 0.7), radius);
  ctx.fill();

  ctx.restore();
}

export function renderProceduralFrames(params: {
  appearance: CritterAppearance;
  action: Fallout2ActionKey;
  direction: Fallout2Direction;
}): string[] {
  const { appearance, action, direction } = params;
  const { cellWidth, cellHeight, anchorX, anchorY, outlineHex } = FALLOUT2_HD_STANDARD;
  const count = ACTION_FRAMES[action] ?? 1;

  const isLeft = direction === "W" || direction === "NW" || direction === "SW";
  const isBack = direction === "NE" || direction === "NW";
  const isSide = direction === "E" || direction === "W";

  const frames: string[] = [];

  for (let i = 0; i < count; i++) {
    const canvas = document.createElement("canvas");
    canvas.width = cellWidth;
    canvas.height = cellHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not draw an offline sprite.");
    ensureRoundRect(ctx);
    ctx.imageSmoothingEnabled = false;

    const t = count > 1 ? i / (count - 1) : 0;
    const phase = t * Math.PI * 2;
    const sin = Math.sin(phase);
    const cos = Math.cos(phase);

    ctx.fillStyle = "rgba(15, 12, 10, 0.36)";
    ctx.beginPath();
    ctx.ellipse(anchorX, anchorY, 23, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    const strideBob = action === "walk" ? -Math.abs(sin) * 3.5 : action === "run" ? -Math.abs(sin) * 6 : 0;
    const fallAngle =
      action === "deathBack"
        ? -t * 1.48
        : action === "deathForward"
        ? t * 1.48
        : action === "hitFront"
        ? -Math.sin(t * Math.PI) * 0.28
        : action === "dodge"
        ? -Math.sin(t * Math.PI) * 0.22
        : 0;

    ctx.save();
    ctx.translate(anchorX, anchorY - 2 + strideBob);
    if (isLeft) ctx.scale(-1, 1);
    ctx.rotate(fallAngle);

    const bulk =
      appearance.outfit === "power"
        ? 1.32
        : appearance.outfit === "combat"
        ? 1.15
        : appearance.outfit === "leather"
        ? 1.06
        : 1.0;

    const torsoW = Math.round((isSide ? 18 : 23) * bulk);
    const torsoH = Math.round(42 * (appearance.outfit === "power" ? 1.06 : 1));
    const hipY = -44;
    const shoulderY = hipY - torsoH + 6;

    const swingAmp = action === "run" ? 17 : action === "walk" ? 11 : 0;
    const backFootX = -4 - sin * swingAmp;
    const backFootY = -3 - Math.max(0, -cos) * (swingAmp * 0.35);
    const frontFootX = 5 + sin * swingAmp;
    const frontFootY = -2 - Math.max(0, cos) * (swingAmp * 0.35);

    const legColor =
      appearance.outfit === "power"
        ? appearance.primaryColor
        : appearance.outfit === "leather"
        ? "#3B2F2F"
        : shadeHex(appearance.primaryColor, -0.14);

    drawShadedLimb(ctx, -3, hipY, backFootX, backFootY - 4, 5 * bulk, legColor, outlineHex);
    drawShadedLimb(ctx, backFootX - 1, backFootY - 2, backFootX + 5, backFootY, 4 * bulk, "#1E1B18", outlineHex);

    drawShadedLimb(ctx, 3, hipY, frontFootX, frontFootY - 4, 5.2 * bulk, legColor, outlineHex);
    drawShadedLimb(ctx, frontFootX - 1, frontFootY - 2, frontFootX + 5, frontFootY, 4.2 * bulk, "#292524", outlineHex);

    const backHandX = isSide ? 4 : 9;
    const backHandY = action.includes("rifle") ? shoulderY + 14 : shoulderY + 26 + sin * (swingAmp * 0.5);
    drawShadedLimb(ctx, isSide ? 2 : 6, shoulderY + 2, backHandX, backHandY, 4.2 * bulk, appearance.primaryColor, outlineHex);

    const tx = -Math.round(torsoW / 2);
    const ty = hipY - torsoH;

    ctx.fillStyle = outlineHex;
    ctx.beginPath();
    ctx.roundRect(tx - 1, ty - 1, torsoW + 2, torsoH + 2, 5);
    ctx.fill();

    ctx.fillStyle = appearance.primaryColor;
    ctx.beginPath();
    ctx.roundRect(tx, ty, torsoW, torsoH, 4);
    ctx.fill();

    ctx.fillStyle = shadeHex(appearance.primaryColor, 0.2);
    ctx.fillRect(tx + 1, ty + 1, Math.max(3, Math.round(torsoW * 0.45)), torsoH - 2);
    ctx.fillStyle = shadeHex(appearance.primaryColor, -0.25);
    ctx.fillRect(tx + Math.round(torsoW * 0.65), ty + 1, Math.round(torsoW * 0.35), torsoH - 2);

    if (appearance.outfit === "vault") {
      ctx.fillStyle = appearance.secondaryColor;
      ctx.fillRect(tx + 2, ty + 1, torsoW - 4, 4);
      if (!isSide) ctx.fillRect(-2, ty + 4, 4, torsoH - 8);
      ctx.fillStyle = "#451A03";
      ctx.fillRect(tx, hipY - 6, torsoW, 5);
    } else if (appearance.outfit === "leather") {
      ctx.fillStyle = appearance.secondaryColor;
      ctx.fillRect(tx + 1, ty + 2, Math.round(torsoW * 0.65), Math.round(torsoH * 0.55));
      ctx.fillStyle = "#292524";
      ctx.fillRect(tx, hipY - 7, torsoW, 6);
    } else if (appearance.outfit === "combat" || appearance.outfit === "power") {
      ctx.fillStyle = appearance.secondaryColor;
      ctx.beginPath();
      ctx.roundRect(tx + 2, ty + 3, torsoW - 4, Math.round(torsoH * 0.52), 3);
      ctx.fill();
      if (appearance.outfit === "power" && (isBack || isSide)) {
        drawShadedLimb(ctx, tx - 4, ty + 6, tx - 4, ty + 24, 5, shadeHex(appearance.primaryColor, -0.15), outlineHex);
      }
    }

    const headY = ty - 11;
    const headR = appearance.outfit === "power" ? 10 : 8.5;
    const headFill =
      appearance.outfit === "power" || appearance.outfit === "combat"
        ? appearance.secondaryColor
        : appearance.skinColor;

    ctx.fillStyle = outlineHex;
    ctx.beginPath();
    ctx.arc(1, headY, headR + 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = headFill;
    ctx.beginPath();
    ctx.arc(1, headY, headR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = shadeHex(headFill, 0.22);
    ctx.beginPath();
    ctx.arc(-1, headY - 2, headR * 0.65, 0, Math.PI * 2);
    ctx.fill();

    if (!isBack) {
      if (appearance.outfit === "power") {
        ctx.fillStyle = "#0F172A";
        ctx.fillRect(1, headY - 3, 8, 4);
        ctx.fillStyle = "#38BDF8";
        ctx.fillRect(2, headY - 2, 6, 2);
      } else {
        ctx.fillStyle = outlineHex;
        ctx.fillRect(4, headY - 2, 2, 2);
      }
    }

    let handX = -2 - sin * (swingAmp * 0.65);
    let handY = shoulderY + 26;

    if (action === "pistolAim" || action === "pistolFire") {
      handX = 14 - (action === "pistolFire" && i === 1 ? 3 : 0);
      handY = shoulderY + 4;
    } else if (action === "rifleAim" || action === "rifleFire") {
      handX = 15 - (action === "rifleFire" && i === 1 ? 3 : 0);
      handY = shoulderY + 7;
    } else if (action === "punch") {
      handX = 4 + Math.sin(t * Math.PI) * 16;
      handY = shoulderY + 4;
    } else if (action === "meleeSwing" || action === "meleeThrust") {
      handX = 6 + Math.sin(t * Math.PI) * 14;
      handY = shoulderY + 2 - Math.cos(t * Math.PI) * 8;
    }

    const armFill = appearance.outfit === "leather" ? appearance.skinColor : appearance.primaryColor;
    drawShadedLimb(ctx, -2, shoulderY + 2, handX, handY, 4.4 * bulk, armFill, outlineHex);

    if (appearance.outfit !== "vault") {
      const pauldronColor = appearance.outfit === "leather" ? "#78350F" : appearance.secondaryColor;
      drawShadedLimb(ctx, -4, shoulderY, 1, shoulderY + 5, 5.5 * bulk, pauldronColor, outlineHex);
    }

    if (!isBack && appearance.weapon !== "unarmed") {
      if (appearance.weapon === "knife") {
        drawShadedLimb(ctx, handX + 2, handY, handX + 13, handY - 3, 2, "#E2E8F0", outlineHex);
      } else if (appearance.weapon === "pistol") {
        drawShadedLimb(ctx, handX + 1, handY - 2, handX + 13, handY - 2, 2.5, "#475569", outlineHex);
      } else if (appearance.weapon === "rifle") {
        drawShadedLimb(ctx, handX - 6, handY, handX + 22, handY - 2, 2.6, "#334155", outlineHex);
        drawShadedLimb(ctx, handX - 8, handY + 1, handX, handY, 3, "#78350F", outlineHex);
      }

      if ((action === "pistolFire" || action === "rifleFire") && i === 1) {
        const muzzleX = appearance.weapon === "rifle" ? handX + 25 : handX + 16;
        const muzzleY = handY - 2;
        ctx.fillStyle = "#FEF08A";
        ctx.beginPath();
        ctx.arc(muzzleX, muzzleY, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#F97316";
        ctx.beginPath();
        ctx.arc(muzzleX, muzzleY, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
    frames.push(canvas.toDataURL("image/png"));
  }

  return frames;
}

export function generateProceduralActionAllDirs(params: {
  appearance: CritterAppearance;
  action: Fallout2ActionKey;
}): Record<Fallout2Direction, string[]> {
  const out = {} as Record<Fallout2Direction, string[]>;
  for (const dir of FALLOUT2_DIRECTIONS) {
    out[dir] = renderProceduralFrames({
      appearance: params.appearance,
      action: params.action,
      direction: dir,
    });
  }
  return out;
}

/** Generates all 14 Fallout 2 actions across all 6 directions in one batch. */
export function generateFullCritterBatch(
  appearance: CritterAppearance
): Record<Fallout2ActionKey, { directions: Record<Fallout2Direction, string[]> }> {
  const keys = Object.keys(FALLOUT2_HD_STANDARD.actionCodes) as Fallout2ActionKey[];
  const result = {} as Record<
    Fallout2ActionKey,
    { directions: Record<Fallout2Direction, string[]> }
  >;
  for (const action of keys) {
    result[action] = {
      directions: generateProceduralActionAllDirs({ appearance, action }),
    };
  }
  return result;
}

export const generateAll14ActionsOffline = generateFullCritterBatch;

