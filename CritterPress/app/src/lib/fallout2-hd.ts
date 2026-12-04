/**
 * Standard 2x HD Remastered Fallout 2 (sfall 32-bit) Sprite Pipeline
 * Enforces unified 132x186 frame geometry, modern painted isometric prompts,
 * 1px silhouette contour (#141210), and grounded isometric contact shadows.
 */

export const FALLOUT2_DIRECTIONS = ["NE", "E", "SE", "SW", "W", "NW"] as const;
export type Fallout2Direction = (typeof FALLOUT2_DIRECTIONS)[number];

export const PRIMARY_DIRECTIONS: readonly Fallout2Direction[] = ["NE", "E", "SE"] as const;
export const FALLOUT2_PRIMARY_DIRECTIONS = PRIMARY_DIRECTIONS;

export const MIRROR_DIRECTION_MAP: Record<Fallout2Direction, Fallout2Direction> = {
  NE: "NW",
  E: "W",
  SE: "SW",
  SW: "SE",
  W: "E",
  NW: "NE",
};

export const FALLOUT2_MIRROR_PAIRS: ReadonlyArray<readonly [Fallout2Direction, Fallout2Direction]> = [
  ["NE", "NW"],
  ["E", "W"],
  ["SE", "SW"],
] as const;

export function getOppositeDirection(dir: Fallout2Direction): Fallout2Direction {
  return MIRROR_DIRECTION_MAP[dir];
}

export const FALLOUT2_HD_STANDARD = {
  cellWidth: 132,
  cellHeight: 186,
  classicCellWidth: 66,
  classicCellHeight: 93,
  anchorX: 66,
  anchorY: 168,
  classicAnchorX: 33,
  classicAnchorY: 84,
  transparentHex: "#0000FF",
  outlineHex: "#14110F",
  defaultFps: 10,
  /** Target character height inside the 186px cell (~82% of cell height) */
  targetSpriteHeight: 152,
  /** Feet anchor point from bottom of cell (leaves room for grounded shadow) */
  footAnchorOffsetY: 16,
  /** Clockwise Fallout 2 direction order: 0=NE, 1=E, 2=SE, 3=SW, 4=W, 5=NW */
  directions: FALLOUT2_DIRECTIONS,
  actionCodes: {
    idle: "AA",
    walk: "AB",
    run: "AT",
    dodge: "AN",
    hitFront: "AO",
    deathBack: "BA",
    deathForward: "BB",
    punch: "AQ",
    meleeSwing: "DG",
    meleeThrust: "DF",
    pistolAim: "HH",
    pistolFire: "HJ",
    rifleAim: "JH",
    rifleFire: "JJ",
  } as const,
  outlineColor: [20, 18, 16, 255] as const,
  shadow: {
    radiusX: 28,
    radiusY: 12,
    opacity: 0.45,
  },
} as const;

export type Fallout2ActionKey = keyof typeof FALLOUT2_HD_STANDARD.actionCodes;

export type ActionCategoryKey = "movement" | "combat" | "reactions";

export interface Fallout2ActionMeta {
  key: Fallout2ActionKey;
  label: string;
  code: string;
  category: ActionCategoryKey;
  defaultFrames: number;
}

export const FALLOUT2_ACTIONS: readonly Fallout2ActionMeta[] = [
  { key: "idle", label: "Idle / Stand", code: "AA", category: "movement", defaultFrames: 4 },
  { key: "walk", label: "Walk Cycle", code: "AB", category: "movement", defaultFrames: 8 },
  { key: "run", label: "Run Cycle", code: "AT", category: "movement", defaultFrames: 8 },
  { key: "dodge", label: "Dodge", code: "AN", category: "movement", defaultFrames: 4 },
  { key: "punch", label: "Punch", code: "AQ", category: "combat", defaultFrames: 6 },
  { key: "meleeSwing", label: "Knife Swing", code: "DG", category: "combat", defaultFrames: 6 },
  { key: "meleeThrust", label: "Knife Thrust", code: "DF", category: "combat", defaultFrames: 6 },
  { key: "pistolAim", label: "Pistol Aim", code: "HH", category: "combat", defaultFrames: 3 },
  { key: "pistolFire", label: "Pistol Fire", code: "HJ", category: "combat", defaultFrames: 5 },
  { key: "rifleAim", label: "Rifle Aim", code: "JH", category: "combat", defaultFrames: 3 },
  { key: "rifleFire", label: "Rifle Fire", code: "JJ", category: "combat", defaultFrames: 5 },
  { key: "hitFront", label: "Take Hit", code: "AO", category: "reactions", defaultFrames: 4 },
  { key: "deathBack", label: "Death (Back)", code: "BA", category: "reactions", defaultFrames: 6 },
  { key: "deathForward", label: "Death (Fwd)", code: "BB", category: "reactions", defaultFrames: 6 },
] as const;

export const ACTION_FRAME_COUNTS: Record<Fallout2ActionKey, number> = {
  idle: 4,
  walk: 8,
  run: 8,
  dodge: 5,
  hitFront: 4,
  deathBack: 6,
  deathForward: 6,
  punch: 5,
  meleeSwing: 6,
  meleeThrust: 6,
  pistolAim: 3,
  pistolFire: 5,
  rifleAim: 3,
  rifleFire: 5,
};

export function sanitizeCritterPrefix(critterPrefix: string): string {
  return critterPrefix.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "HMJMPS";
}

export function formatFallout2FrmFilename(
  critterPrefix: string,
  action: Fallout2ActionKey,
  direction?: Fallout2Direction,
): string {
  const prefix = sanitizeCritterPrefix(critterPrefix);
  const code = FALLOUT2_HD_STANDARD.actionCodes[action];
  if (!direction) return `${prefix}${code}.FRM`;
  const dirIndex = FALLOUT2_DIRECTIONS.indexOf(direction);
  if (dirIndex === -1) return `${prefix}${code}.FRM`;
  return `${prefix}${code}_${dirIndex}.FRM`;
}

export async function mirrorSpriteFrameHorizontal(frameUrl: string): Promise<string> {
  const response = await fetch(frameUrl);
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Could not initialize 2D canvas context for mirroring.");
  }
  ctx.imageSmoothingEnabled = false;
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas.toDataURL("image/png");
}

export async function fillMirroredDirections(
  directions: Partial<Record<Fallout2Direction, string[]>>,
  forceOverwrite = false,
): Promise<Partial<Record<Fallout2Direction, string[]>>> {
  const result: Partial<Record<Fallout2Direction, string[]>> = { ...directions };
  for (const primary of PRIMARY_DIRECTIONS) {
    const opposite = MIRROR_DIRECTION_MAP[primary];
    const primaryFrames = result[primary] ?? [];
    const oppositeFrames = result[opposite] ?? [];
    if (primaryFrames.length > 0 && (forceOverwrite || oppositeFrames.length === 0)) {
      result[opposite] = await Promise.all(primaryFrames.map((frame) => mirrorSpriteFrameHorizontal(frame)));
    } else if (oppositeFrames.length > 0 && (forceOverwrite || primaryFrames.length === 0)) {
      result[primary] = await Promise.all(oppositeFrames.map((frame) => mirrorSpriteFrameHorizontal(frame)));
    }
  }
  return result;
}

/**
 * Generates a standardized modern remastered Fallout 2 prompt for any character & pose.
 */
export function buildModernFalloutPrompt(options: {
  characterDescription: string;
  poseDescription: string;
  direction?: Fallout2Direction;
  isSheet?: boolean;
}): string {
  const { characterDescription, poseDescription, direction, isSheet } = options;

  const styleDirectives = [
    "high-detail 2D isometric CRPG character sprite",
    "modern remastered Wasteland 3 and Underrail painted realism style",
    "crisp anatomical proportions, worn leather and metal textures, subtle warm rim lighting",
    "clean readable silhouette, isolated on a solid flat #FF00FF magenta background",
    "no floor tiles, no scenery, no text, no watermarks, full body visible from head to boots",
  ].join(", ");

  if (isSheet) {
    return [
      `6-row isometric character sprite sheet of ${characterDescription}`,
      `performing ${poseDescription}.`,
      "Rows ordered top-to-bottom strictly as: facing upper-right (NE), facing right (E), facing lower-right (SE), facing lower-left (SW), facing left (W), facing upper-left (NW).",
      "Consistent scale, lighting, and foot alignment across every frame.",
      styleDirectives,
    ].join(" ");
  }

  const facingText = direction ? `facing ${direction}, ` : "";
  return `Single full-body isometric character sprite of ${characterDescription}, ${facingText}${poseDescription}. ${styleDirectives}.`;
}

/**
 * Applies the 2x HD Remastered visual standard to a cutout transparent sprite Data URL:
 * 1. Normalizes scale & foot anchor into a 132x186 cell
 * 2. Enhances midtone contrast & saturation for crisp detail
 * 3. Adds a 1px dark #141210 outer contour
 * 4. Stamps a grounded isometric contact shadow beneath the boots
 */
export async function standardizeModernSprite(
  transparentDataUrl: string,
  options: {
    addOutline?: boolean;
    addShadow?: boolean;
    enhanceContrast?: boolean;
  } = {},
): Promise<string> {
  const { addOutline = true, addShadow = true, enhanceContrast = true } = options;
  const { cellWidth, cellHeight, targetSpriteHeight, footAnchorOffsetY } = FALLOUT2_HD_STANDARD;

  const img = await loadImage(transparentDataUrl);
  const bounds = getOpaqueBounds(img);

  const canvas = document.createElement("canvas");
  canvas.width = cellWidth;
  canvas.height = cellHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return transparentDataUrl;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (!bounds) return canvas.toDataURL("image/png");

  const scale = Math.min((cellWidth - 16) / bounds.width, targetSpriteHeight / bounds.height);
  const drawW = Math.round(bounds.width * scale);
  const drawH = Math.round(bounds.height * scale);
  const drawX = Math.round((cellWidth - drawW) / 2);
  const drawY = Math.round(cellHeight - footAnchorOffsetY - drawH);

  if (addShadow) {
    const footCenterX = Math.round(cellWidth / 2);
    const footCenterY = cellHeight - footAnchorOffsetY - 2;
    const grad = ctx.createRadialGradient(
      footCenterX,
      footCenterY,
      2,
      footCenterX,
      footCenterY,
      FALLOUT2_HD_STANDARD.shadow.radiusX,
    );
    grad.addColorStop(0, `rgba(0, 0, 0, ${FALLOUT2_HD_STANDARD.shadow.opacity})`);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");

    ctx.save();
    ctx.translate(footCenterX, footCenterY);
    ctx.scale(1, FALLOUT2_HD_STANDARD.shadow.radiusY / FALLOUT2_HD_STANDARD.shadow.radiusX);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, FALLOUT2_HD_STANDARD.shadow.radiusX, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const spriteCanvas = document.createElement("canvas");
  spriteCanvas.width = cellWidth;
  spriteCanvas.height = cellHeight;
  const sCtx = spriteCanvas.getContext("2d");
  if (!sCtx) return transparentDataUrl;

  sCtx.imageSmoothingEnabled = true;
  sCtx.imageSmoothingQuality = "high";
  if (enhanceContrast) {
    sCtx.filter = "contrast(1.08) saturate(1.06)";
  }
  sCtx.drawImage(img, bounds.x, bounds.y, bounds.width, bounds.height, drawX, drawY, drawW, drawH);
  sCtx.filter = "none";

  if (addOutline) {
    applyOnePixelOutline(sCtx, cellWidth, cellHeight, FALLOUT2_HD_STANDARD.outlineColor);
  }

  ctx.drawImage(spriteCanvas, 0, 0);
  return canvas.toDataURL("image/png");
}

/**
 * Formats a standardized Fallout 2 FRM-compatible filename:
 * e.g., formatFallout2Filename("HMLTHR", "walk", "SE", 0) -> "HMLTHRAB2_f00.png"
 */
export function formatFallout2Filename(
  baseCode8Char: string,
  action: Fallout2ActionKey,
  direction: Fallout2Direction,
  frameIndex?: number,
): string {
  const cleanBase = baseCode8Char.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6).padEnd(6, "X");
  const actionSuffix = FALLOUT2_HD_STANDARD.actionCodes[action];
  const dirIndex = FALLOUT2_HD_STANDARD.directions.indexOf(direction);
  const frameTag = typeof frameIndex === "number" ? `_f${String(frameIndex).padStart(2, "0")}` : "";
  return `${cleanBase}${actionSuffix}${Math.max(0, dirIndex)}${frameTag}.png`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load sprite image."));
    img.src = src;
  });
}

function getOpaqueBounds(img: HTMLImageElement) {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = data[(y * width + x) * 4 + 3] ?? 0;
      if (alpha > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

function applyOnePixelOutline(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  rgba: readonly [number, number, number, number],
) {
  const imgData = ctx.getImageData(0, 0, width, height);
  const src = imgData.data;
  const out = new Uint8ClampedArray(src);

  const isSolid = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return false;
    return (src[(y * width + x) * 4 + 3] ?? 0) > 128;
  };

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      if ((src[idx + 3] ?? 0) > 40) continue;

      if (isSolid(x - 1, y) || isSolid(x + 1, y) || isSolid(x, y - 1) || isSolid(x, y + 1)) {
        out[idx] = rgba[0];
        out[idx + 1] = rgba[1];
        out[idx + 2] = rgba[2];
        out[idx + 3] = rgba[3];
      }
    }
  }

  ctx.putImageData(new ImageData(out, width, height), 0, 0);
}

export const FALLOUT2_STYLE_LOCK = [
  "Classic 1998 Fallout 2 isometric pre-rendered 3D sprite style.",
  "Solid pure #0000FF chroma-blue background only, zero pink/magenta/white fringe, crisp dark #14110F 1px pixel silhouette edge.",
  "Fixed 45-degree top-left overhead sun lighting with consistent brightness across every frame.",
  "Soft dark elliptical contact shadow directly under the boots on the ground plane; no wall shadows or shifting dramatic shadows.",
  "Natural human anatomy and weight distribution: knees bend forward only, natural hip rise/drop during strides, counter-swinging arms, and boots planted firmly on the hex floor.",
].join(" ");

export const FALLOUT2_NEGATIVE_PROMPT = [
  "pink background",
  "magenta background",
  "pink halo",
  "magenta outline",
  "purple fringe",
  "checkerboard background",
  "backwards feet",
  "twisted ankles",
  "reversed boots",
  "floating in air",
  "changing lighting",
  "shifting shadows",
  "dramatic rim light",
  "motion blur",
  "anti-aliased blurry edges",
  "cropped head or feet",
  "multiple characters",
].join(", ");

export const DIRECTION_POSE_HINTS: Record<Fallout2Direction, string> = {
  NE: "Facing isometric North-East (up-right away from camera at 30 degrees); back-right 3/4 view; both toes/boots strictly pointing up-right toward NE.",
  E: "Facing isometric East (profile right); clean right-side view; both toes/boots strictly pointing right toward E.",
  SE: "Facing isometric South-East (down-right toward camera at 30 degrees); classic Fallout 2 front-right 3/4 view; both toes/boots strictly pointing down-right toward SE.",
  SW: "Facing isometric South-West (down-left toward camera at 30 degrees); classic Fallout 2 front-left 3/4 view; both toes/boots strictly pointing down-left toward SW.",
  W: "Facing isometric West (profile left); clean left-side view; both toes/boots strictly pointing left toward W.",
  NW: "Facing isometric North-West (up-left away from camera at 30 degrees); back-left 3/4 view; both toes/boots strictly pointing up-left toward NW.",
};

/**
 * Canonical Fallout 2 biomechanical pose keyframes for natural movement across every frame.
 */
export const ACTION_POSE_KEYFRAMES: Record<Fallout2ActionKey, readonly string[]> = {
  idle: [
    "Frame 1/4: Balanced combat-ready stance, weight 55% on back leg, knees slightly soft, relaxed shoulders, hands at sides.",
    "Frame 2/4: Subtle inhale (+1px chest rise), slight weight shift onto lead foot, forearms steady.",
    "Frame 3/4: Peak calm breath posture, subtle relaxed head micro-settle, grounded boots.",
    "Frame 4/4: Exhale settle back to neutral stance, knees unlocked, ready for transition.",
  ],
  walk: [
    "Frame 1/8 (Right Heel Strike): Right heel touches ground ahead along facing line, left trail foot pushes off ball of foot, left arm swings forward.",
    "Frame 2/8 (Right Weight Acceptance): Right knee bends ~15 degrees absorbing weight (-2px hip drop), left foot lifts off ground behind, torso upright.",
    "Frame 3/8 (Right Mid-Stance Pass): Body passes directly over planted right leg (+2px head rise), relaxed left foot swings forward past right ankle, arms near torso.",
    "Frame 4/8 (Right Push-Off): Right heel lifts to push forward, left knee drives ahead preparing to step, right arm swings forward.",
    "Frame 5/8 (Left Heel Strike): Left heel touches ground ahead along facing line, right trail foot pushes off toes, right arm swings forward.",
    "Frame 6/8 (Left Weight Acceptance): Left knee bends ~15 degrees absorbing weight (-2px hip drop), right foot lifts off ground behind, natural shoulder counter-rotation.",
    "Frame 7/8 (Left Mid-Stance Pass): Body passes directly over planted left leg (+2px head rise), relaxed right foot swings past left ankle.",
    "Frame 8/8 (Left Push-Off): Left heel rises onto forefoot, right leg extends forward to complete smooth continuous walk loop.",
  ],
  run: [
    "Frame 1/8 (Right Sprint Strike): 15-degree forward athletic torso lean, right forefoot strikes ahead, left leg trails high behind, elbows bent 90 degrees pumping.",
    "Frame 2/8 (Right Compression): Deep knee bend absorbing sprint impact (-3px hip drop), left knee drives rapidly forward.",
    "Frame 3/8 (Right Explosive Drive): Right leg extends powerfully backward off toes, left thigh lifted forward, opposite arm driving up.",
    "Frame 4/8 (Airborne Stride Float): Brief mid-stride suspension (+3px rise), both feet off ground, clean athletic scissor stride.",
    "Frame 5/8 (Left Sprint Strike): Left forefoot lands ahead along facing line, right leg trailing behind, forward momentum lean.",
    "Frame 6/8 (Left Compression): Left knee absorbs impact (-3px hip drop), right knee drives forward through center.",
    "Frame 7/8 (Left Explosive Drive): Left leg pushes off ground, right knee reaches forward stride peak.",
    "Frame 8/8 (Airborne Return Float): Second mid-stride suspension (+3px rise) transitioning seamlessly back into Frame 1.",
  ],
  dodge: [
    "Frame 1/5: Alert defensive crouch, knees bend quickly (-3px), hands guard upper chest.",
    "Frame 2/5: Torso leans sharply back and sideways away from incoming strike, front heel pivots slightly.",
    "Frame 3/5: Peak evasion lean, weight loaded onto back bent knee, head tucked behind lead shoulder.",
    "Frame 4/5: Springing back upright from back leg, torso re-centering over hips.",
    "Frame 5/5: Solid balanced recovery stance, both boots planted squarely on hex floor.",
  ],
  punch: [
    "Frame 1/5: Boxing guard stance, weight shifts onto rear foot, rear shoulder and hip coil back.",
    "Frame 2/5: Front foot steps 10cm forward, hips rotate ahead of shoulders initiating punch.",
    "Frame 3/5: Full jab/cross arm extension at shoulder height, torso rotated into punch, rear heel pivoted.",
    "Frame 4/5: Natural follow-through recoil, fist begins snapping back to guard, front knee absorbs momentum.",
    "Frame 5/5: Fist returns to chin guard, front foot settles back into balanced combat stance.",
  ],
  meleeSwing: [
    "Frame 1/6: One-handed blade/club drawn back over shoulder, hips coiled, lead foot planted.",
    "Frame 2/6: Front foot steps into strike, torso unwinds ahead of swinging arm.",
    "Frame 3/6: Horizontal slash crosses center at chest height, full arm extension, grounded wide stance.",
    "Frame 4/6: Follow-through arc finishes across body, rear heel pivots naturally with hip turn.",
    "Frame 5/6: Weapon decelerates and lifts back toward ready guard.",
    "Frame 6/6: Smooth return to balanced close-combat ready stance.",
  ],
  meleeThrust: [
    "Frame 1/6: Blade held low at hip, rear knee loads weight for forward lunge.",
    "Frame 2/6: Front leg lunges forward, shoulder drops behind weapon line.",
    "Frame 3/6: Full straight forward thrust at mid-torso height, back leg straight, front knee bent.",
    "Frame 4/6: Brief impact hold at full reach, off-hand balanced behind torso.",
    "Frame 5/6: Front leg pushes back to recover stance while drawing blade back.",
    "Frame 6/6: Upright neutral combat guard.",
  ],
  pistolAim: [
    "Frame 1/3: Drawing pistol from hip holster, knees settle into stable stance.",
    "Frame 2/3: Raising pistol to chest level, support hand meets grip.",
    "Frame 3/3: Two-handed isometric Weaver/isosceles pistol aim straight along facing line, steady shoulders.",
  ],
  pistolFire: [
    "Frame 1/5: Locked two-handed pistol aim on target along facing line, stable stance.",
    "Frame 2/5: Shot fired — compact crisp yellow-orange muzzle flash at barrel tip, wrist kicks upward ~12 degrees.",
    "Frame 3/5: Smoke wisp dissipates, elbows absorb recoil impulse, shoulders stay grounded.",
    "Frame 4/5: Barrel lowers smoothly back onto target sightline.",
    "Frame 5/5: Settled two-handed aim ready for next shot.",
  ],
  rifleAim: [
    "Frame 1/3: Lifting two-handed rifle from low-ready waist position, lead foot forward.",
    "Frame 2/3: Stock seats firmly into shoulder pocket, cheek aligns along receiver.",
    "Frame 3/3: Steady two-handed rifle aim along facing line, left hand supporting forend.",
  ],
  rifleFire: [
    "Frame 1/5: Braced two-handed rifle aim, front knee slightly bent into shot.",
    "Frame 2/5: Rifle fires — bright directional muzzle flash at barrel tip, stock kicks back 2px into shoulder.",
    "Frame 3/5: Shoulder absorbs recoil, muzzle settles slightly high, faint barrel smoke.",
    "Frame 4/5: Weight shifts forward again as barrel realigns onto target.",
    "Frame 5/5: Steady shouldered rifle aim.",
  ],
  hitFront: [
    "Frame 1/4: Sudden chest impact, upper torso snaps backward, chin tucks.",
    "Frame 2/4: Peak stagger back, front heel lifts slightly as weight shifts onto rear leg, arms flail outward.",
    "Frame 3/4: Rear leg catches balance, torso begins pulling forward over hips.",
    "Frame 4/4: Grounded recovery back into combat guard.",
  ],
  deathBack: [
    "Frame 1/6: Heavy stagger backward from impact, knees buckle, arms throw wide.",
    "Frame 2/6: Losing balance backward, hips drop toward ground, heels slide slightly.",
    "Frame 3/6: Mid-fall backward at 45 degrees, torso collapsing.",
    "Frame 4/6: Back hits hex floor, legs kick upward briefly.",
    "Frame 5/6: Limbs settle flat onto ground plane.",
    "Frame 6/6: Motionless supine body lying flat on hex tile within cell bounds.",
  ],
  deathForward: [
    "Frame 1/6: Knees buckle forward from impact, torso folds downward.",
    "Frame 2/6: Falling forward onto knees, hands reach down toward ground.",
    "Frame 3/6: Upper body collapses forward past knees.",
    "Frame 4/6: Chest and forearms strike ground plane.",
    "Frame 5/6: Legs straighten out behind as body settles.",
    "Frame 6/6: Motionless prone body lying face-down on hex tile within cell bounds.",
  ],
};

export function getFramePoseDescription(
  action: Fallout2ActionKey,
  frameIndex: number
): string {
  const frames = ACTION_POSE_KEYFRAMES[action];
  if (!frames || frames.length === 0) return "";
  return frames[frameIndex % frames.length];
}

export function buildFallout2FramePrompt(params: {
  characterPrompt: string;
  action: Fallout2ActionKey;
  direction: Fallout2Direction;
  frameIndex: number;
}): string {
  const { characterPrompt, action, direction, frameIndex } = params;
  const pose = getFramePoseDescription(action, frameIndex);
  const dirHint = DIRECTION_POSE_HINTS[direction];
  return [
    FALLOUT2_STYLE_LOCK,
    `Character: ${characterPrompt.trim() || "Vault dweller in armored jumpsuit"}.`,
    `Orientation: ${dirHint}`,
    `Animation Pose: ${pose}`,
  ].join(" ");
}

const FALLOUT2_SAFE_PALETTE_RGB: ReadonlyArray<readonly [number, number, number]> = [
  [20, 17, 15],
  [36, 30, 26],
  [54, 46, 39],
  [74, 63, 53],
  [96, 82, 69],
  [120, 103, 87],
  [146, 126, 107],
  [173, 151, 129],
  [201, 178, 154],
  [226, 205, 182],
  [42, 48, 36],
  [60, 69, 50],
  [82, 94, 68],
  [106, 120, 88],
  [132, 148, 110],
  [34, 44, 58],
  [49, 64, 84],
  [68, 88, 114],
  [92, 116, 148],
  [122, 148, 182],
  [78, 34, 26],
  [112, 46, 34],
  [148, 62, 44],
  [184, 84, 56],
  [216, 118, 72],
  [124, 96, 38],
  [162, 128, 48],
  [202, 164, 64],
  [234, 198, 92],
  [44, 44, 46],
  [72, 72, 76],
  [104, 104, 110],
  [140, 140, 146],
  [178, 178, 184],
  [214, 214, 220],
];

function snapToSafeFallout2Color(
  r: number,
  g: number,
  b: number
): readonly [number, number, number] {
  let best = FALLOUT2_SAFE_PALETTE_RGB[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < FALLOUT2_SAFE_PALETTE_RGB.length; i++) {
    const c = FALLOUT2_SAFE_PALETTE_RGB[i];
    const dr = r - c[0];
    const dg = g - c[1];
    const db = b - c[2];
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }
  return best;
}

/**
 * Strips pink/magenta AND blue AI background artifacts, removes edge halo pixels,
 * normalizes overall sprite brightness, and auto-centers + grounds the lowest boot
 * pixel directly onto Fallout 2's anchor (x=66, y=168) to eliminate frame jitter.
 */
export async function cleanGroundAndNormalizeFrame(
  frameUrl: string,
  options?: {
    targetLuma?: number;
    offsetX?: number;
    offsetY?: number;
    quantizeFo2Palette?: boolean;
  }
): Promise<string> {
  if (typeof document === "undefined" || !frameUrl) return frameUrl;

  const targetLuma = options?.targetLuma ?? 116;
  const manualOffsetX = options?.offsetX ?? 0;
  const manualOffsetY = options?.offsetY ?? 0;
  const quantizeFo2Palette = options?.quantizeFo2Palette ?? false;

  const res = await fetch(frameUrl);
  const blob = await res.blob();
  const bitmap = await createImageBitmap(blob);

  const w: number = FALLOUT2_HD_STANDARD.cellWidth;
  const h: number = FALLOUT2_HD_STANDARD.cellHeight;

  const workCanvas = document.createElement("canvas");
  workCanvas.width = w;
  workCanvas.height = h;
  const workCtx = workCanvas.getContext("2d");
  if (!workCtx) {
    bitmap.close();
    return frameUrl;
  }

  workCtx.imageSmoothingEnabled = false;
  workCtx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const img = workCtx.getImageData(0, 0, w, h);
  const data = img.data;

  // Step 1: Detect corner background color so custom pink/magenta/blue backdrops are cleanly keyed out
  const cornerIdx = 0;
  const bgR = data[cornerIdx];
  const bgG = data[cornerIdx + 1];
  const bgB = data[cornerIdx + 2];

  let lumaSum = 0;
  let fgCount = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    if (a < 32) {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = 0;
      continue;
    }

    // Key out chroma-blue (#0000FF)
    const isBlueKey = b > 155 && r < 95 && g < 95;
    // Key out pink / magenta (#FF00FF, #FF69B4, light pink fringes)
    const isPinkKey = r > 155 && b > 110 && g < Math.min(r, b) * 0.72;
    // Key out pixels matching the sampled corner background
    const cornerDist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
    const isCornerBg = data[cornerIdx + 3] > 200 && cornerDist < 55;

    if (isBlueKey || isPinkKey || isCornerBg) {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = 0;
    } else {
      // De-fringe residual pink/blue tint on semi-edge pixels
      if (r > 130 && b > 110 && g < 85) {
        const avg = Math.round((r + g + b) / 3);
        data[i] = avg;
        data[i + 1] = avg;
        data[i + 2] = avg;
      }
      data[i + 3] = 255;
      lumaSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      fgCount++;
    }
  }

  // Step 2: Equalize brightness & optional Fallout 2 safe palette quantization
  const avgLuma = fgCount > 0 ? lumaSum / fgCount : targetLuma;
  const gain = Math.min(1.3, Math.max(0.75, targetLuma / Math.max(24, avgLuma)));

  let minX = w;
  let maxX = 0;
  let maxY = 0;
  let massXSum = 0;
  let massCount = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (data[idx + 3] === 0) continue;

      let r = Math.min(255, Math.round(data[idx] * gain));
      let g = Math.min(255, Math.round(data[idx + 1] * gain));
      let b = Math.min(255, Math.round(data[idx + 2] * gain));

      if (quantizeFo2Palette) {
        const snapped = snapToSafeFallout2Color(r, g, b);
        r = snapped[0];
        g = snapped[1];
        b = snapped[2];
      }

      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      massXSum += x;
      massCount++;
    }
  }

  workCtx.putImageData(img, 0, 0);

  // Step 3: Auto-center horizontally on anchorX (66) and ground feet at anchorY (168)
  const outCanvas = document.createElement("canvas");
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext("2d");
  if (!outCtx) return workCanvas.toDataURL("image/png");

  outCtx.imageSmoothingEnabled = false;
  outCtx.clearRect(0, 0, w, h);

  if (massCount > 0) {
    const centerX = Math.round(massXSum / massCount);
    const shiftX = FALLOUT2_HD_STANDARD.anchorX - centerX + manualOffsetX;
    const shiftY = FALLOUT2_HD_STANDARD.anchorY - maxY + manualOffsetY;
    outCtx.drawImage(workCanvas, shiftX, shiftY);
  } else {
    outCtx.drawImage(workCanvas, manualOffsetX, manualOffsetY);
  }

  return outCanvas.toDataURL("image/png");
}

/**
 * Horizontally mirrors a single sprite frame (data URL or blob URL)
 * using nearest-neighbor pixel rendering so NE/E/SE flip cleanly into NW/W/SW.
 */


export async function runWithConcurrency<T, R>(
  items: readonly T[],
  worker: (item: T, index: number) => Promise<R>,
  concurrency = 4
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function next(): Promise<void> {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, Math.max(1, items.length)) },
    () => next()
  );
  await Promise.all(workers);
  return results;
}
