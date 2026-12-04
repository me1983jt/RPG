import { buildModernFalloutPrompt } from "@/lib/fallout2-hd";

export type Anim = {
  code: string;
  name: string;
  pose: string;
  stillOf?: string;
};

export type Family = {
  id: string;
  title: string;
  rows: number;
  cols: number;
  codes: string[];
};

const WEAPONS: Record<string, string> = {
  D: "knife",
  E: "club",
  F: "sledgehammer",
  G: "spear",
  H: "pistol",
  I: "submachine gun",
  J: "rifle",
  K: "energy rifle",
  L: "minigun",
  M: "rocket launcher",
};

const ACTIONS: Record<string, string> = {
  A: "standing idle with the weapon held ready",
  B: "walking with the weapon held ready",
  C: "drawing the weapon from the hip",
  D: "putting the weapon away at the hip",
  E: "blocking with the weapon, the whole weapon visible",
  F: "thrusting with the weapon, the whole weapon visible",
  G: "swinging the weapon, the whole weapon visible",
  H: "aiming the weapon toward the lower right, the whole weapon visible",
  I: "lowering the weapon from aim back to a ready hold, the whole weapon visible",
  J: "firing once, a small flash at the muzzle, the whole weapon visible",
  K: "firing a short burst, the whole weapon visible",
  L: "firing continuously, a short beam, the whole weapon visible",
  M: "throwing the weapon, the whole body and weapon visible",
};

const LINES = `
AA|stand|standing idle, feet apart, arms at his sides
AB|walk|walking, one foot forward, short arm swing
AE|climb|climbing, one knee lifted, one hand raised to a ledge
AK|pickup|crouching, one hand reaching to the ground
AL|use|standing, both hands forward at chest height
AN|dodge|leaning sideways in a sidestep, one foot out
AO|hit front|hit from the front, torso bent back
AP|hit back|hit from behind, stumbling forward
AQ|punch|a straight punch, arm extended, both feet down
AR|kick|a forward kick, the raised leg fully in frame
AS|throw|an overhand throw, the whole arm in frame
AT|run|running, long stride, body leaning forward
BA|fall back|falling backward onto his back, legs kicked up, same as a critter fall-back pose
BB|fall front|falling forward onto his front, arms out, same as a critter fall-front pose
BD|big hole|lying on his back in a shallow crater
BE|charred body|standing rigid, clothes and skin blackened, same pose as the charred-body frame
BF|chunks of flesh|the body breaking into a few pieces in the burst pose, not a cartoon
BG|dancing autofire|standing and jolting as if hit by a burst, feet planted
BH|electrify|standing and jolting with a few thin sparks, feet planted
BI|sliced in half|folded at the waist in the knockdown pose, no extra gore
BJ|burned to nothing|the figure reduced to a small flame on the ground
BK|electrified to nothing|the figure reduced to a small spark on the ground
BL|exploded to nothing|the figure replaced by a small dust puff on the ground
BM|melted to nothing|the figure slumped into a low puddle shape
BN|fire dance|standing and stepping while a small flame clings to the body
BO|fall back blood|falling backward onto his back, a small stain under him
BP|fall front blood|falling forward onto his front, a small stain under him
CH|prone to standing|pushing up from face-down on the ground into a crouch
CJ|back to standing|sitting up from lying on the back
DA|knife stand|
DB|knife walk|
DC|knife take out|
DD|knife put away|
DE|knife parry|
DF|knife thrust|
DG|knife swing|
DM|knife throw|
EA|club stand|
EB|club walk|
EC|club take out|
ED|club put away|
EE|club parry|
EF|club thrust|
EG|club swing|
FA|sledge stand|
FB|sledge walk|
FC|sledge take out|
FD|sledge put away|
FE|sledge parry|
FF|sledge thrust|
FG|sledge swing|
GA|spear stand|
GB|spear walk|
GC|spear take out|
GD|spear put away|
GE|spear parry|
GF|spear thrust|
GG|spear swing|
GM|spear throw|
HA|pistol stand|
HB|pistol walk|
HC|pistol take out|
HD|pistol put away|
HE|pistol parry|
HH|pistol point|
HI|pistol unpoint|
HJ|pistol fire|
IA|smg stand|
IB|smg walk|
IC|smg take out|
ID|smg put away|
IE|smg parry|
IH|smg point|
II|smg unpoint|
IJ|smg fire|
IK|smg burst|
JA|rifle stand|
JB|rifle walk|
JC|rifle take out|
JD|rifle put away|
JE|rifle parry|
JH|rifle point|
JI|rifle unpoint|
JJ|rifle fire|
JK|rifle burst|
KA|laser stand|
KB|laser walk|
KC|laser take out|
KD|laser put away|
KE|laser parry|
KH|laser point|
KI|laser unpoint|
KJ|laser fire|
KK|laser burst|
KL|laser continuous fire|
LA|minigun stand|
LB|minigun walk|
LC|minigun take out|
LD|minigun put away|
LE|minigun parry|
LH|minigun point|
LI|minigun unpoint|
LK|minigun burst|
MA|launcher stand|
MB|launcher walk|
MC|launcher take out|
MD|launcher put away|
ME|launcher parry|
MH|launcher point|
MI|launcher unpoint|
MJ|launcher fire|
NA|called shot|a flat green pixel silhouette of the same person, standing, like a targeting dummy
RA|fall back still||BA
RB|fall front still||BB
RD|big hole still||BD
RE|charred body still||BE
RF|chunks of flesh still||BF
RG|dancing autofire still||BG
RH|electrify still||BH
RI|sliced in half still||BI
RJ|burned to nothing still||BJ
RK|electrified to nothing still||BK
RL|exploded to nothing still||BL
RM|melted to nothing still||BM
RO|fall back blood still||BO
RP|fall front blood still||BP
AU|unused|standing idle, unused slot
BC|bad landing|lying crumpled after a drop, figure intact
RC|bad landing still||BC
`.trim();

const ALL: Anim[] = LINES.split("\n").map((line) => {
  const [code, name, pose = "", stillOf = ""] = line.split("|");
  return {
    code,
    name,
    pose,
    stillOf: stillOf || undefined,
  };
});

const BY_CODE = new Map(ALL.map((anim) => [anim.code, anim]));

const BASE = `
AA AB AE AK AL AN AO AP AQ AR
AS AT BA BB BD BF BG BI BL BM
BO BP CH CJ DA DB DC DD DE DF
DG DM EA EB EC ED EE EF EG FA
FB FC FD FE FF FG GA GB GC GD
GE GF GM HA HB HC HD HE HH HI
HJ IA IB IC ID IE IH II IJ IK
JA JB JC JD JE JH JI JJ JK KA
KB KC KD KE KH KI KJ KK KL LA
LB LC LD LE LH LI LK MA MB MC
MD ME MH MI MJ RA RB RD RF RG
RI RL RM RO RP
`
  .trim()
  .split(/\s+/);

const VAULT_M = `
AA AB AE AK AL AN AO AP AQ AR
AS AT BA BB BD BE BF BG BH BI
BJ BK BL BM BN BO BP CH CJ DA
DB DC DD DE DF DG DM EA EB EC
ED EE EF EG FA FB FC FD FE FF
FG GA GB GC GD GE GF GG GM HA
HB HC HD HE HH HI HJ IA IB IC
ID IE IH II IJ IK JA JB JC JD
JE JH JI JJ JK KA KB KC KD KE
KH KI KJ KK KL LA LB LC LD LE
LH LI LK MA MB MC MD ME MH MI
MJ NA RA RB RD RE RF RG RH RI
RJ RK RL RM RO RP
`
  .trim()
  .split(/\s+/);

function insertAfter(codes: string[], after: string, extra: string[]): string[] {
  const index = codes.indexOf(after);
  if (index < 0) throw new Error(`Missing ${after}`);
  const next = codes.slice();
  next.splice(index + 1, 0, ...extra);
  return next;
}

export type Kit = {
  id: string;
  title: string;
  codes: string[];
};

export const KITS: Kit[] = [
  { id: "vault-m", title: "Vault suit, male", codes: VAULT_M },
  { id: "vault-f", title: "Vault suit, female", codes: insertAfter(BASE, "GF", ["GG"]) },
  { id: "combat-f", title: "Combat armor, female", codes: insertAfter(insertAfter(BASE, "BB", ["BC"]), "RB", ["RC"]) },
  { id: "combat-m", title: "Combat armor, male", codes: BASE },
  { id: "metal-f", title: "Metal armor, female", codes: BASE },
  { id: "metal-m", title: "Metal armor, male", codes: insertAfter(BASE, "AT", ["AU"]) },
];

function familiesFrom(anims: Anim[]): Family[] {
  const live = anims.filter((anim) => !anim.stillOf);
  const families: Family[] = [];
  for (let index = 0; index < live.length; index += 10) {
    const slice = live.slice(index, index + 10);
    const cols = Math.min(5, slice.length);
    const rows = Math.ceil(slice.length / cols);
    const first = slice[0]?.code ?? "row";
    const last = slice[slice.length - 1]?.code ?? first;
    families.push({
      id: `${first}-${last}`,
      title: first === last ? first : `${first}–${last}`,
      rows,
      cols,
      codes: slice.map((anim) => anim.code),
    });
  }
  return families;
}

export function sheetFor(id: string): { id: string; title: string; anims: Anim[]; families: Family[] } {
  const kit = KITS.find((item) => item.id === id) ?? KITS[0];
  if (!kit) throw new Error("No sheet layouts.");
  const anims = kit.codes.map((code) => {
    const anim = BY_CODE.get(code);
    if (!anim) throw new Error(`Unknown animation ${code}`);
    return anim;
  });
  return { id: kit.id, title: kit.title, anims, families: familiesFrom(anims) };
}

export const ANIMS: Anim[] = sheetFor("vault-m").anims;
export const FAMILIES: Family[] = sheetFor("vault-m").families;

export const SHEET_COLS = 10;
export const DRAW_CAP = 20;

export const DIRECTIONS = ["NE", "E", "SE", "SW", "W", "NW"] as const;

export function hasCode(code: string) {
  return BY_CODE.has(code);
}

export function animByCode(code: string): Anim {
  const anim = BY_CODE.get(code);
  if (!anim) throw new Error(`Unknown animation ${code}`);
  return anim;
}

export function poseFor(anim: Anim): string {
  if (anim.pose) return anim.pose;
  if (anim.stillOf) return "the same pose held still";
  const weapon = WEAPONS[anim.code[0] ?? ""];
  const action = ACTIONS[anim.code[1] ?? ""];
  if (weapon && action) return `${weapon}, ${action}`;
  return anim.name;
}

export function familyOf(code: string, families: Family[] = FAMILIES): Family | undefined {
  return families.find((family) => family.codes.includes(code));
}

export function nextFamily(filled: Set<string>, families: Family[] = FAMILIES): Family | undefined {
  return families.find((family) => family.codes.some((code) => !filled.has(code)));
}

function sheetLead(note: string): string {
  return [
    buildModernFalloutPrompt({
      characterDescription: note,
      poseDescription: "the named critter-sheet action",
      isSheet: true,
    }),
    "Same clothes in every cell. Only the pose changes. Every character is the same height.",
  ].join(" ");
}

export function buildSheetPrompt(note: string, codes: string[], rows: number, cols: number): string {
  const steps = codes.map((code, index) => {
    const anim = animByCode(code);
    return `${index + 1}. ${anim.code} ${anim.name}: ${poseFor(anim)}. Same size as every other cell.`;
  });
  const extra = rows * cols - codes.length;
  return [
    sheetLead(note),
    `Exactly ${rows} rows and ${cols} columns of equal cells.`,
    "Exactly one character per cell. Solid flat #FF00FF magenta behind them. No floor, no text, no numbers, no borders.",
    "Read left to right, top to bottom:",
    steps.join(" "),
    extra > 0 ? "Leave the last empty cells solid flat #FF00FF magenta." : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function buildFacingPrompt(note: string, pose: string): string {
  return [
    sheetLead(note),
    "Exactly 2 rows and 3 columns of equal cells.",
    "Exactly one character per cell. Solid flat #FF00FF magenta behind them. No floor, no text, no numbers, no borders.",
    `Pose in every cell: ${pose}. It is the same person turned in place. Do not change the face, clothes, or body.`,
    "Order left to right, top to bottom: facing upper right, facing right, facing lower right, facing lower left, facing left, facing upper left.",
  ].join(" ");
}

export function buildCyclePrompt(note: string, pose: string): string {
  return [
    sheetLead(note),
    "Exactly 2 rows and 2 columns, four frames of one cycle, all facing lower right.",
    "Exactly one character per cell. Solid flat #FF00FF magenta behind them. No floor, no text, no borders.",
    `Action: ${pose}.`,
    "Order: contact, passing, opposite contact, passing.",
  ].join(" ");
}
