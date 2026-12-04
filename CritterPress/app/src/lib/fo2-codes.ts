// Every Fallout 2 critter animation code, derived from fallout2-ce src/art.cc _art_get_code() and animation.h.
export type CodeInfo = { code: string; name: string; group: string };

const UNARMED: [string, string][] = [
  ["AA", "stand"], ["AB", "walk"], ["AC", "jump begin"], ["AD", "jump end"], ["AE", "climb ladder"], ["AF", "falling"],
  ["AG", "up stairs right"], ["AH", "up stairs left"], ["AI", "down stairs right"], ["AJ", "down stairs left"],
  ["AK", "pick up (hands to ground)"], ["AL", "use (hands middle)"], ["AM", "hands up"], ["AN", "dodge"],
  ["AO", "hit from front"], ["AP", "hit from back"], ["AQ", "punch"], ["AR", "kick"], ["AS", "throw"], ["AT", "run"],
];
const DEATHS = [
  "fall back", "fall front", "bad landing", "big hole", "charred body", "chunks of flesh", "dancing autofire", "electrify",
  "sliced in half", "burned to nothing", "electrified to nothing", "exploded to nothing", "melted to nothing", "fire dance",
  "fall back blood", "fall front blood",
];
export const WEAPONS: [string, string][] = [
  ["D", "knife"], ["E", "club"], ["F", "hammer"], ["G", "spear"], ["H", "pistol"], ["I", "SMG"], ["J", "rifle/shotgun"],
  ["K", "energy rifle"], ["L", "minigun"], ["M", "rocket launcher"],
];
const WEAPON_ACTIONS: [string, string][] = [
  ["A", "stand"], ["B", "walk"], ["C", "take out"], ["D", "put away"], ["E", "dodge / parry"], ["F", "thrust"], ["G", "swing"],
  ["H", "aim"], ["I", "un-aim"], ["J", "fire single"], ["K", "fire burst"], ["L", "fire continuous"],
];

export const ALL_CODES: CodeInfo[] = (() => {
  const out: CodeInfo[] = UNARMED.map(([code, name]) => ({ code, name, group: "Unarmed" }));
  DEATHS.forEach((name, i) => out.push({ code: "B" + String.fromCharCode(65 + i), name, group: "Knockdown & death" }));
  DEATHS.forEach((name, i) => out.push({ code: "R" + String.fromCharCode(65 + i), name: name + " (last frame)", group: "Death, single frame" }));
  out.push({ code: "CH", name: "prone to standing", group: "Get up" }, { code: "CJ", name: "back to standing", group: "Get up" });
  out.push({ code: "NA", name: "called-shot picture", group: "Other" });
  for (const [w, wname] of WEAPONS) {
    for (const [a, aname] of WEAPON_ACTIONS) out.push({ code: w + a, name: `${wname}: ${aname}`, group: `Weapon ${w} (${wname})` });
    if (w === "D" || w === "G") out.push({ code: w + "M", name: `${wname}: throw`, group: `Weapon ${w} (${wname})` });
  }
  return out;
})();

const BY_CODE = new Map(ALL_CODES.map((c) => [c.code, c]));
export function codeInfo(code: string): CodeInfo | undefined {
  return BY_CODE.get(code.toUpperCase());
}
export function isKnownCode(code: string): boolean {
  return BY_CODE.has(code.toUpperCase());
}
