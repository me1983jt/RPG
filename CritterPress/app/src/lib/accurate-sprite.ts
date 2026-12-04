import {
  buildModernFalloutPrompt,
  standardizeModernSprite,
  type Fallout2ActionKey,
  type Fallout2Direction,
} from "./modernize-sprite";

export interface SpriteGeneratorAdapter {
  /**
   * Your existing API call to generate an image.
   * Passing `referenceImageUrl` (the approved Idle AA sprite) locks character proportions,
   * colors, and gear across every direction and animation.
   */
  generateImage: (params: {
    prompt: string;
    referenceImageUrl?: string;
    seed?: number;
    width: number;
    height: number;
  }) => Promise<string>;

  /** Your existing chroma-key background removal function (from raster.ts) */
  removeBackground: (rawDataUrl: string) => Promise<string>;
}

const generationCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 60;

function getCacheKey(prompt: string, seed: number | undefined, hasRef: boolean): string {
  return `${seed ?? "noseed"}::${hasRef ? "ref" : "noref"}::${prompt}`;
}

function saveToCache(key: string, value: string) {
  if (generationCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = generationCache.keys().next().value;
    if (oldestKey) generationCache.delete(oldestKey);
  }
  generationCache.set(key, value);
}

export async function generateAccurateSprite(
  adapter: SpriteGeneratorAdapter,
  options: {
    characterDescription: string;
    action: Fallout2ActionKey;
    direction: Fallout2Direction;
    referenceIdleUrl?: string;
    seed?: number;
    bypassCache?: boolean;
  },
): Promise<string> {
  const { characterDescription, action, direction, referenceIdleUrl, seed, bypassCache = false } = options;
  const accuracyPrompt = buildHighAccuracyPrompt(characterDescription, action, direction, Boolean(referenceIdleUrl));
  const cacheKey = getCacheKey(accuracyPrompt, seed, Boolean(referenceIdleUrl));
  if (!bypassCache && generationCache.has(cacheKey)) {
    const cached = generationCache.get(cacheKey);
    if (cached) return cached;
  }

  const rawUrl = await adapter.generateImage({
    prompt: accuracyPrompt,
    referenceImageUrl: referenceIdleUrl,
    seed,
    width: 384,
    height: 512,
  });

  const keyedUrl = await adapter.removeBackground(rawUrl);
  const standardizedUrl = await standardizeModernSprite(keyedUrl, {
    addOutline: true,
    addShadow: true,
    enhanceContrast: true,
  });

  saveToCache(cacheKey, standardizedUrl);
  return standardizedUrl;
}

export async function fillDirectionsFastParallel(
  adapter: SpriteGeneratorAdapter,
  options: {
    characterDescription: string;
    action: Fallout2ActionKey;
    missingDirections: Fallout2Direction[];
    referenceIdleUrl?: string;
    seed?: number;
    concurrency?: number;
    onDirectionComplete?: (dir: Fallout2Direction, dataUrl: string) => void;
  },
): Promise<Partial<Record<Fallout2Direction, string>>> {
  const { characterDescription, action, missingDirections, referenceIdleUrl, seed, concurrency = 3, onDirectionComplete } = options;
  const results: Partial<Record<Fallout2Direction, string>> = {};
  const queue = [...missingDirections];

  async function worker() {
    while (queue.length > 0) {
      const dir = queue.shift();
      if (!dir) break;
      const spriteUrl = await generateAccurateSprite(adapter, {
        characterDescription,
        action,
        direction: dir,
        referenceIdleUrl,
        seed,
      });
      results[dir] = spriteUrl;
      onDirectionComplete?.(dir, spriteUrl);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, missingDirections.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function buildHighAccuracyPrompt(
  characterDescription: string,
  action: Fallout2ActionKey,
  direction: Fallout2Direction,
  hasReference: boolean,
): string {
  const angleDescriptions: Record<Fallout2Direction, string> = {
    NE: "viewed from behind-right at a strict 30-degree isometric elevated camera angle, facing upper-right away from camera",
    E: "viewed in right profile at a strict 30-degree isometric elevated camera angle, facing directly right",
    SE: "viewed from front-right at a strict 30-degree isometric elevated camera angle, facing lower-right toward camera",
    SW: "viewed from front-left at a strict 30-degree isometric elevated camera angle, facing lower-left toward camera",
    W: "viewed in left profile at a strict 30-degree isometric elevated camera angle, facing directly left",
    NW: "viewed from behind-left at a strict 30-degree isometric elevated camera angle, facing upper-left away from camera",
  };

  const poseDirectives: Record<Fallout2ActionKey, string> = {
    idle: "standing alert in a balanced combat-ready neutral stance, arms relaxed at sides, feet shoulder-width apart",
    walk: "mid-stride walking pose, one leg stepping forward, opposite arm swinging naturally, upright torso",
    run: "dynamic sprinting stride, body leaning slightly forward, knees raised, arms pumping",
    dodge: "crouching sideways in a quick defensive evade, knees bent, torso tucked",
    hitFront: "recoiling backward from a frontal impact, shoulders hunched, head snapped back slightly",
    deathBack: "lying flat on their back defeated on the ground, limbs sprawled naturally",
    deathForward: "lying face-down defeated on the ground, arms bent near torso",
    punch: "throwing a sharp forward right-hand jab, weight shifted onto front foot",
    meleeSwing: "two-handed horizontal melee weapon swing follow-through, torso twisted",
    meleeThrust: "lunging forward with a one-handed knife or spear thrust, arm fully extended",
    pistolAim: "standing steady aiming a handgun with both hands extended toward target",
    pistolFire: "firing a handgun with crisp muzzle flash and slight recoil kick",
    rifleAim: "shouldering and aiming a two-handed rifle downrange, cheek welded to stock",
    rifleFire: "firing a two-handed rifle with bright muzzle flash and shoulder recoil",
  };

  const basePrompt = buildModernFalloutPrompt({
    characterDescription,
    poseDescription: `${poseDirectives[action]}, ${angleDescriptions[direction]}`,
    direction,
    isSheet: false,
  });

  const lockInstructions = [
    "Strict 1:1 character consistency: keep exact same face, hairstyle, armor colors, belt, and boots.",
    "Centered vertically with 15% headroom and boots planted squarely at bottom center.",
    hasReference ? "Match the exact character design, colors, and proportions from the reference image." : "",
  ]
    .filter(Boolean)
    .join(" ");

  return `${basePrompt} ${lockInstructions}`;
}
