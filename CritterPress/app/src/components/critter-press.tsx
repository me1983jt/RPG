import { useEffect, useMemo, useRef, useState } from "react";
import { Download, ImageUp, Pause, Play, Sparkles } from "lucide-react";
import {
  type Anim,
  DRAW_CAP,
  DIRECTIONS,
  KITS,
  animByCode,
  buildCyclePrompt,
  buildFacingPrompt,
  buildSheetPrompt,
  familyOf,
  hasCode,
  nextFamily,
  poseFor,
  sheetFor,
} from "@/data/catalog";
import { artFromGrid, animsFor, loadCast, parseSheetName, type CastMember } from "@/lib/cast";
import { forgeFrame } from "@/lib/forge";
import { fillDirectionsFastParallel, generateAccurateSprite, type SpriteGeneratorAdapter } from "@/lib/accurate-sprite";
import { Fallout2StudioShell } from "@/components/fallout2-studio-shell";
import { buildFallout2ExportZip } from "@/lib/export-fallout2-zip";
import { FALLOUT2_DIRECTIONS, FALLOUT2_HD_STANDARD, type Fallout2ActionKey, type Fallout2Direction } from "@/lib/modernize-sprite";
import { ACTION_FRAME_COUNTS, PRIMARY_DIRECTIONS, fillMirroredDirections } from "@/lib/fallout2-hd";
import type { StudioActionState } from "@/components/fallout2-studio-shell";
import { loadProject, saveProject } from "@/lib/library";
import { importFrmFiles } from "@/lib/import-frm";
import { hasApiKey } from "@/lib/settings";
import { loadColorPal } from "@/lib/palette";
void loadColorPal().catch(() => {});
import {
  keyOut,
  cutSprite,
  downloadBlob,
  downloadDataUrl,
  fileToDataUrl,
  renderPoster,
  renderZip,
  shrinkDataUrl,
  sliceGrid,
  splitSheet,
  stripPink,
  type SlotArt,
} from "@/lib/raster";

const SAMPLES: Record<string, string> = {
  "vault-m": "/samples/vault-male.png",
  "vault-f": "/samples/vault-female.png",
  "combat-f": "/samples/combat-female.png",
  "combat-m": "/samples/combat-male.png",
  "metal-f": "/samples/metal-female.png",
  "metal-m": "/samples/metal-male.png",
};
const STYLE = 5;
const DEFAULT_NOTE =
  "adult man with a short beard, tan cap, brown jacket, dark shirt, blue jeans, dark shoes";

type SeedFile = {
  note?: string;
  title?: string;
  slots?: Record<string, SlotArt>;
};

function readsLeft() {
  if (hasApiKey()) return 10_000;
  const used = Number(sessionStorage.getItem("critter-draws") ?? "0");
  return Math.max(0, DRAW_CAP - (Number.isFinite(used) ? used : 0));
}

function spendDraw() {
  const used = Number(sessionStorage.getItem("critter-draws") ?? "0") + 1;
  sessionStorage.setItem("critter-draws", String(used));
  return Math.max(0, DRAW_CAP - used);
}

function withStills(anims: Anim[], slots: Record<string, SlotArt | null>, overwrite: boolean) {
  const next = { ...slots };
  for (const anim of anims) {
    if (!anim.stillOf) continue;
    if (!overwrite && next[anim.code]) continue;
    const src = next[anim.stillOf];
    if (!src) continue;
    next[anim.code] = { poster: src.poster, frames: [src.poster], directions: [] };
  }
  return next;
}

function seedOf(text: string) {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 1_000_000;
}

export function CritterPress() {
  const [still, setStill] = useState("/seed/still.jpg");
  const [note, setNote] = useState(DEFAULT_NOTE);
  const [title, setTitle] = useState("New");
  const [baseCode, setBaseCode] = useState("NEWCHR");
  const [activeAction, setActiveAction] = useState<Fallout2ActionKey>("idle");
  const [activeDirection, setActiveDirection] = useState<Fallout2Direction>("SE");
  const [activeFrameIndex, setActiveFrameIndex] = useState(0);
  const [tab, setTab] = useState("new");
  const [cast, setCast] = useState<CastMember[]>([]);
  const [added, setAdded] = useState<CastMember[]>([]);
  const [fps, setFps] = useState(4);
  const [compareId, setCompareId] = useState("vault-m");
  const [askGen, setAskGen] = useState(false);
  const [genTarget, setGenTarget] = useState("new");
  const [genRef, setGenRef] = useState("still");
  const [pendingStill, setPendingStill] = useState<File | null>(null);
  const [clearOnStill, setClearOnStill] = useState(false);
  const [gridAsk, setGridAsk] = useState<{ file: File; character: string; code: string; rows: number; cols: number; unclear: boolean } | null>(null);
  const [dupAsk, setDupAsk] = useState<{ characterId: string; code: string; next: SlotArt; current: string } | null>(null);
  const [kit, setKit] = useState("vault-m");
  const sheet = useMemo(() => sheetFor(kit), [kit]);
  const anims = sheet.anims;
  const [slots, setSlots] = useState<Record<string, SlotArt | null>>({});
  const [code, setCode] = useState("AA");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(DRAW_CAP);
  const [playing, setPlaying] = useState(true);
  const [frame, setFrame] = useState(0);
  const [mode, setMode] = useState<"turn" | "act" | "reel">("reel");
  const hydrated = useRef(false);
  const poseInput = useRef<HTMLInputElement>(null);
  const addInput = useRef<HTMLInputElement>(null);
  const sheetInput = useRef<HTMLInputElement>(null);
  const stillInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancel = false;
    void (async () => {
      const [project, seedRes, library] = await Promise.all([
        loadProject().catch(() => null),
        fetch("/seed/manifest.json").then((res) => (res.ok ? (res.json() as Promise<SeedFile>) : null)).catch(() => null),
        loadCast().catch(() => [] as CastMember[]),
      ]);
      if (cancel) return;
      setCast(library);
      if (project?.added?.length) setAdded(project.added);
      const merged: Record<string, SlotArt | null> = {};
      if (project) {
        if (project.still) setStill(project.still);
        if (project.note) setNote(project.note);
        if (project.title) setTitle(project.title);
        if (project.kit && KITS.some((item) => item.id === project.kit)) setKit(project.kit);
        if (project.style === STYLE) {
          for (const [key, value] of Object.entries(project.slots)) merged[key] = value;
        }
      } else if (seedRes) {
        if (seedRes.note) setNote(seedRes.note);
      }
      const layout = sheetFor(project?.kit && KITS.some((item) => item.id === project.kit) ? project.kit : "vault-m");
      setSlots(withStills(layout.anims, merged, false));
      setLeft(readsLeft());
      setReady(true);
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
    })();
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (!hydrated.current) {
      hydrated.current = true;
      return;
    }
    void saveProject({ still, note, title, kit, style: STYLE, slots, added }).catch(() => {
      setError("Could not save this sheet in the browser.");
    });
  }, [still, note, title, kit, slots, added, ready]);

  const pinkChecked = useRef(false);
  useEffect(() => {
    if (!ready || pinkChecked.current) return;
    pinkChecked.current = true;
    let cancel = false;
    void (async () => {
      const next: Record<string, SlotArt | null> = { ...slots };
      let changed = false;
      for (const [code, art] of Object.entries(slots)) {
        if (!art) continue;
        const poster = await stripPink(art.poster);
        const frames = await Promise.all(art.frames.map((frame) => stripPink(frame)));
        const directions = await Promise.all(art.directions.map((frame) => stripPink(frame)));
        const touched =
          poster !== art.poster ||
          frames.some((frame, index) => frame !== art.frames[index]) ||
          directions.some((frame, index) => frame !== art.directions[index]);
        if (!touched) continue;
        changed = true;
        next[code] = { poster, frames, directions };
      }
      if (!cancel && changed) setSlots(next);
    })();
    return () => {
      cancel = true;
    };
  }, [ready, slots]);

  const people = useMemo(() => [...cast, ...added], [cast, added]);
  const character = people.find((member) => tab === `char:${member.id}`) ?? null;
  const viewAnims = character ? animsFor(anims, character.extras) : anims;
  const viewSlots = character ? character.slots : slots;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
      // Arrow keys nudge the studio sprite; do not steal them for pose-grid navigation.
      if (event.key.startsWith("Arrow") || event.key === "q" || event.key === "Q" || event.key === "e" || event.key === "E" || event.key === " ") return;
      const index = viewAnims.findIndex((anim) => anim.code === code);
      if (index < 0) return;
      const move = (next: number) => {
        const anim = viewAnims[next];
        if (!anim) return;
        setCode(anim.code);
        setFrame(0);
      };
      if (event.key === "PageDown") move(Math.min(viewAnims.length - 1, index + 10));
      if (event.key === "PageUp") move(Math.max(0, index - 10));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [code, viewAnims]);

  const selected = viewAnims.find((anim) => anim.code === code) ?? animByCode("AA");
  const slot = viewSlots[code] ?? null;
  const filled = useMemo(() => {
    const set = new Set<string>();
    for (const anim of anims) if (slots[anim.code]) set.add(anim.code);
    return set;
  }, [anims, slots]);
  const drawn = filled.size;
  const upcoming = nextFamily(filled, sheet.families);
  const family = familyOf(code, sheet.families);

  const reel = useMemo(
    () =>
      viewAnims.flatMap((anim) => {
        if (!hasCode(anim.code)) return [];
        const art = viewSlots[anim.code];
        if (!art) return [];
        return art.frames.length > 1 ? art.frames : [art.poster];
      }),
    [viewAnims, viewSlots],
  );
  const sequence = useMemo(() => {
    if (mode === "reel") return reel;
    if (!slot) return [];
    if (mode === "turn" && slot.directions.length > 1) return slot.directions;
    if (slot.frames.length > 0) return slot.frames;
    return [slot.poster];
  }, [slot, mode, reel]);
  const shown = sequence.length > 0 ? sequence[frame % sequence.length] : null;

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const ms = Math.max(80, Math.round(1000 / fps));
    const tick = (now: number) => {
      if (now - last > ms) {
        last = now;
        setFrame((value) => {
          if (mode === "turn" && value + 1 >= sequence.length) {
            setPlaying(false);
            return value;
          }
          return value + 1;
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, fps, mode, sequence.length]);

  async function reference() {
    let image = await shrinkDataUrl(still, 768);
    if (image.length > 1_500_000) image = await shrinkDataUrl(still, 480);
    return image;
  }

  async function draw(kind: "pose" | "row" | "facings" | "cycle") {
    if (busy) return;
    if (readsLeft() <= 0) {
      setError("This session's draw limit is used. Upload frames to finish the rest.");
      return;
    }
    const row = kind === "row" ? (upcoming ?? family) : family;
    let prompt = "";
    let rows = 1;
    let cols = 1;
    let codes = [code];
    if (kind === "pose") {
      prompt = buildSheetPrompt(note, [code], 1, 1);
    } else if (kind === "facings") {
      rows = 2;
      cols = 3;
      prompt = buildFacingPrompt(note, poseFor(selected));
    } else if (kind === "cycle") {
      rows = 2;
      cols = 2;
      prompt = buildCyclePrompt(note, poseFor(selected));
    } else {
      if (!row) {
        setError("Every animation row is filled.");
        return;
      }
      codes = row.codes;
      rows = row.rows;
      cols = row.cols;
      prompt = buildSheetPrompt(note, codes, rows, cols);
    }
    setBusy(kind === "row" ? (row?.title ?? "row") : kind);
    setError(null);
    try {
      const result = await forgeFrame({ data: { prompt, reference: await reference(), rows, cols } });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setLeft(spendDraw());
      if (kind === "facings") {
        const pieces = await splitSheet(result.image, 2, 3, 6);
        const directions = pieces.filter((piece): piece is string => Boolean(piece));
        if (directions.length < 4) {
          setError("The six facings came back incomplete. Try again.");
          return;
        }
        const poster = pieces[2] ?? directions[0] ?? result.image;
        setSlots((prev) => ({ ...prev, [code]: { poster, frames: [poster], directions } }));
        setMode("turn");
      } else if (kind === "cycle") {
        const frames = (await splitSheet(result.image, 2, 2, 4)).filter((piece): piece is string => Boolean(piece));
        if (frames.length < 2) {
          setError("The cycle came back incomplete. Try the pose alone.");
          return;
        }
        setSlots((prev) => ({
          ...prev,
          [code]: { poster: frames[0] ?? result.image, frames, directions: prev[code]?.directions ?? [] },
        }));
        setMode("act");
      } else if (rows === 1 && cols === 1) {
        const cut = (await cutSprite(result.image)) ?? result.image;
        setSlots((prev) => withStills(anims, { ...prev, [code]: { poster: cut, frames: [cut], directions: prev[code]?.directions ?? [] } }, false));
      } else {
        const pieces = await splitSheet(result.image, rows, cols, codes.length);
        if (pieces.every((piece) => !piece)) {
          setError("That row didn't come back as separate frames. Draw this pose alone.");
          return;
        }
        setSlots((prev) => {
          const next = { ...prev };
          codes.forEach((slotCode, index) => {
            const piece = pieces[index];
            if (!piece) return;
            next[slotCode] = { poster: piece, frames: [piece], directions: next[slotCode]?.directions ?? [] };
          });
          return withStills(anims, next, false);
        });
      }
      setFrame(0);
    } catch (drawError) {
      setError(drawError instanceof Error ? drawError.message : "Drawing failed.");
    } finally {
      setBusy(null);
    }
  }

  function writeMember(id: string, next: Record<string, SlotArt | null>) {
    const update = (list: CastMember[]) => list.map((member) => (member.id === id ? { ...member, slots: next } : member));
    if (cast.some((member) => member.id === id)) setCast(update);
    else setAdded(update);
  }

  async function frameOf(id: string) {
    if (id === "still") return reference();
    const member = people.find((item) => item.id === id);
    const frame = Object.values(member?.slots ?? {}).find((art) => art?.poster)?.poster;
    if (!frame) throw new Error("That character has no frame yet.");
    return shrinkDataUrl(frame, 768);
  }

  function facingList(art: SlotArt | null | undefined, dir: Fallout2Direction) {
    const stored = art?.facingFrames?.[dir]?.filter(Boolean);
    if (stored?.length) return stored;
    const index = FALLOUT2_DIRECTIONS.indexOf(dir);
    if (dir === "SE" && art?.frames.length) return art.frames;
    const one = art?.directions[index];
    return one ? [one] : [];
  }

  function writeFacing(codeName: string, dir: Fallout2Direction, frames: string[]) {
    const index = FALLOUT2_DIRECTIONS.indexOf(dir);
    const kept = frames.filter(Boolean);
    setSlots((prev) => {
      const existing = prev[codeName];
      const directions = existing?.directions.length === 6 ? [...existing.directions] : ["", "", "", "", "", ""];
      directions[index] = kept[0] ?? "";
      const facingFrames = { ...(existing?.facingFrames ?? {}), [dir]: kept };
      const cycle = dir === "SE" ? kept : existing?.frames.length ? existing.frames : kept;
      return {
        ...prev,
        [codeName]: {
          poster: cycle[0] || kept[0] || "",
          frames: cycle.filter(Boolean),
          directions,
          facingFrames,
        },
      };
    });
  }

  function writeDirection(codeName: string, dir: Fallout2Direction, frames: string[]) {
    writeFacing(codeName, dir, frames);
  }

  function applyActionFrames(action: Fallout2ActionKey, dirs: Partial<Record<Fallout2Direction, string[]>>) {
    const codeName = FALLOUT2_HD_STANDARD.actionCodes[action];
    setSlots((prev) => {
      const existing = prev[codeName];
      const directions = existing?.directions.length === 6 ? [...existing.directions] : ["", "", "", "", "", ""];
      const facingFrames = { ...(existing?.facingFrames ?? {}) };
      for (const dir of FALLOUT2_DIRECTIONS) {
        const kept = (dirs[dir] ?? []).filter(Boolean);
        if (!kept.length) continue;
        facingFrames[dir] = kept;
        directions[FALLOUT2_DIRECTIONS.indexOf(dir)] = kept[0] ?? "";
      }
      const se = facingFrames.SE?.filter(Boolean) ?? existing?.frames ?? [];
      const poster = se[0] || Object.values(facingFrames).find((frames) => frames?.[0])?.[0] || existing?.poster || "";
      return {
        ...prev,
        [codeName]: {
          poster,
          frames: se,
          directions,
          facingFrames,
        },
      };
    });
    setCode(codeName);
    setActiveAction(action);
    setActiveFrameIndex(0);
  }

  function spriteAdapter(): SpriteGeneratorAdapter {
    return {
      generateImage: async ({ prompt, referenceImageUrl }) => {
        if (readsLeft() <= 0) throw new Error("This session's draw limit is used.");
        const reference = referenceImageUrl?.startsWith("data:image/") ? referenceImageUrl : undefined;
        const result = await forgeFrame({
          data: { prompt: prompt.slice(0, 3900), reference, rows: 1, cols: 1 },
        });
        if (!result.ok) throw new Error(result.error);
        setLeft(spendDraw());
        return result.image;
      },
      removeBackground: async (raw) => {
        const keyed = await keyOut(raw);
        if (!keyed) throw new Error("Could not cut that sprite out.");
        return keyed;
      },
    };
  }

  async function idleLock() {
    const idle = slots.AA;
    const southEast = idle?.directions[FALLOUT2_HD_STANDARD.directions.indexOf("SE")];
    if (southEast?.startsWith("data:image/")) return southEast;
    if (idle?.poster?.startsWith("data:image/")) return idle.poster;
    return reference();
  }

  async function generateFacing(action: Fallout2ActionKey, dir: Fallout2Direction) {
    if (busy) return;
    const codeName = FALLOUT2_HD_STANDARD.actionCodes[action];
    setBusy(`${codeName} ${dir}`);
    setError(null);
    try {
      const cut = await generateAccurateSprite(spriteAdapter(), {
        characterDescription: note,
        action,
        direction: dir,
        referenceIdleUrl: await idleLock(),
        seed: seedOf(note),
      });
      writeDirection(codeName, dir, [cut]);
      setCode(codeName);
      setTab("new");
    } catch (drawError) {
      setError(drawError instanceof Error ? drawError.message : "Drawing failed.");
    } finally {
      setBusy(null);
    }
  }

  async function fillMissing(action: Fallout2ActionKey, options?: { mirrorMode?: boolean; frameCount?: number }) {
    if (busy) return;
    const mirrorMode = options?.mirrorMode ?? false;
    const frameCount = Math.max(1, options?.frameCount ?? ACTION_FRAME_COUNTS[action] ?? 1);
    const codeName = FALLOUT2_HD_STANDARD.actionCodes[action];
    const art = slots[codeName];
    const pool = mirrorMode ? PRIMARY_DIRECTIONS : FALLOUT2_DIRECTIONS;
    const missing = pool.filter((dir) => facingList(art, dir).length === 0);
    if (missing.length === 0 && !mirrorMode) return;
    setBusy(codeName);
    setError(null);
    try {
      const lock = await idleLock();
      const drawn: Partial<Record<Fallout2Direction, string[]>> = {};
      for (const dir of FALLOUT2_DIRECTIONS) {
        const existing = facingList(art, dir);
        if (existing.length) drawn[dir] = existing;
      }
      for (let frame = 0; frame < frameCount; frame += 1) {
        const stillMissing = missing.filter((dir) => (drawn[dir]?.length ?? 0) <= frame);
        if (stillMissing.length === 0) break;
        await fillDirectionsFastParallel(spriteAdapter(), {
          characterDescription: `${note} Animation frame ${frame + 1} of ${frameCount}. Only the limbs change for this step of the cycle.`,
          action,
          missingDirections: [...stillMissing],
          referenceIdleUrl: lock,
          seed: seedOf(note) + frame * 17,

          onDirectionComplete: (dir, url) => {
            const next = [...(drawn[dir] ?? []), url];
            drawn[dir] = next;
            writeFacing(codeName, dir, next);
          },
        });
      }
      if (mirrorMode) {
        const mirrored = await fillMirroredDirections(drawn, false);
        for (const dir of FALLOUT2_DIRECTIONS) {
          const frames = mirrored[dir];
          if (frames?.length) writeFacing(codeName, dir, frames);
        }
      }
      setCode(codeName);
      setTab("new");
    } catch (drawError) {
      setError(drawError instanceof Error ? drawError.message : "Drawing failed.");
    } finally {
      setBusy(null);
    }
  }

  async function mirrorAction(action: Fallout2ActionKey) {
    const codeName = FALLOUT2_HD_STANDARD.actionCodes[action];
    const art = slots[codeName];
    const current: Partial<Record<Fallout2Direction, string[]>> = {};
    for (const dir of FALLOUT2_DIRECTIONS) {
      const frames = facingList(art, dir);
      if (frames.length) current[dir] = frames;
    }
    const mirrored = await fillMirroredDirections(current, false);
    for (const dir of FALLOUT2_DIRECTIONS) {
      const frames = mirrored[dir];
      if (frames?.length) writeFacing(codeName, dir, frames);
    }
  }

  function replaceOneFrame(codeName: string, dir: Fallout2Direction, frameIndex: number, frame: string) {
    const index = FALLOUT2_DIRECTIONS.indexOf(dir);
    setSlots((prev) => {
      const existing = prev[codeName];
      const directions = existing?.directions.length === 6 ? [...existing.directions] : ["", "", "", "", "", ""];
      if (dir === "SE") {
        const frames = existing?.facingFrames?.SE?.length
          ? [...existing.facingFrames.SE]
          : existing?.frames.length
            ? [...existing.frames]
            : [frame];
        frames[Math.min(frameIndex, Math.max(frames.length - 1, 0))] = frame;
        directions[index] = frames[0] ?? frame;
        const facingFrames = { ...(existing?.facingFrames ?? {}), SE: frames };
        return { ...prev, [codeName]: { poster: frames[0] || frame, frames, directions, facingFrames } };
      }
      const current = existing?.facingFrames?.[dir]?.length ? [...existing.facingFrames[dir]] : [frame];
      current[Math.min(frameIndex, Math.max(current.length - 1, 0))] = frame;
      directions[index] = current[0] ?? frame;
      const facingFrames = { ...(existing?.facingFrames ?? {}), [dir]: current };
      return {
        ...prev,
        [codeName]: {
          poster: existing?.poster || frame,
          frames: existing?.frames.length ? existing.frames : current,
          directions,
          facingFrames,
        },
      };
    });
  }

  async function redoFrame(action: Fallout2ActionKey, dir: Fallout2Direction, frameIndex: number) {
    if (busy) return;
    const codeName = FALLOUT2_HD_STANDARD.actionCodes[action];
    setBusy(`${codeName} ${dir}`);
    setError(null);
    try {
      const cut = await generateAccurateSprite(spriteAdapter(), {
        characterDescription: note,
        action,
        direction: dir,
        referenceIdleUrl: await idleLock(),
        seed: seedOf(note),
        bypassCache: true,
      });
      replaceOneFrame(codeName, dir, frameIndex, cut);
    } catch (drawError) {
      setError(drawError instanceof Error ? drawError.message : "Drawing failed.");
    } finally {
      setBusy(null);
    }
  }

  async function makeSheet() {
    if (busy) return;
    setAskGen(false);
    setError(null);
    const fillingNew = genTarget === "new";
    const target = people.find((item) => item.id === genTarget);
    let current: Record<string, SlotArt | null> = fillingNew ? { ...slots } : { ...(target?.slots ?? {}) };
    const save = (next: Record<string, SlotArt | null>) => {
      current = next;
      if (fillingNew) setSlots(next);
      else if (target) writeMember(target.id, next);
    };
    const todo = sheet.families
      .map((row) => ({ ...row, codes: row.codes.filter((slotCode) => !current[slotCode]) }))
      .filter((row) => row.codes.length > 0);
    if (todo.length === 0) {
      setError("Every action on that sheet is already drawn. Use Redo for one cell.");
      return;
    }
    let anchor: string;
    try {
      anchor = await frameOf(fillingNew ? genRef : genTarget);
    } catch (stillError) {
      setError(stillError instanceof Error ? stillError.message : "Could not read the reference.");
      return;
    }
    for (let index = 0; index < todo.length; index += 1) {
      if (readsLeft() <= 0) {
        setError("This session's draw limit is used. Come back and press Generate to finish the rest.");
        break;
      }
      const row = todo[index];
      if (!row) continue;
      const cols = Math.min(5, row.codes.length);
      const rows = Math.ceil(row.codes.length / cols);
      setBusy(`${row.title} ${index + 1}/${todo.length}`);
      try {
        const result = await forgeFrame({
          data: {
            prompt: buildSheetPrompt(note, row.codes, rows, cols),
            reference: anchor,
            rows,
            cols,
          },
        });
        if (!result.ok) {
          setError(result.error);
          break;
        }
        setLeft(spendDraw());
        const pieces = await splitSheet(result.image, rows, cols, row.codes.length);
        if (pieces.every((piece) => !piece)) {
          setError(`${row.title} didn't split into frames. Press Generate to try the rest.`);
          break;
        }
        const next = { ...current };
        row.codes.forEach((slotCode, pieceIndex) => {
          const piece = pieces[pieceIndex];
          if (!piece) return;
          next[slotCode] = { poster: piece, frames: [piece], directions: next[slotCode]?.directions ?? [] };
        });
        save(withStills(anims, next, false));
      } catch (drawError) {
        setError(drawError instanceof Error ? drawError.message : "Drawing failed.");
        break;
      }
    }
    setBusy(null);
    setFrame(0);
  }

  async function redoSelected() {
    if (busy) return;
    setError(null);
    if (readsLeft() <= 0) {
      setError("This session's draw limit is used.");
      return;
    }
    setBusy(code);
    try {
      const anchor = await frameOf(character ? character.id : genRef);
      const result = await forgeFrame({
        data: { prompt: buildSheetPrompt(note, [code], 1, 1), reference: anchor, rows: 1, cols: 1 },
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setLeft(spendDraw());
      const cut = (await cutSprite(result.image)) ?? result.image;
      const art = { poster: cut, frames: [cut], directions: slot?.directions ?? [] };
      if (character) writeMember(character.id, { ...character.slots, [code]: art });
      else setSlots((prev) => withStills(anims, { ...prev, [code]: art }, false));
      setMode("act");
      setFrame(0);
    } catch (drawError) {
      setError(drawError instanceof Error ? drawError.message : "Drawing failed.");
    } finally {
      setBusy(null);
    }
  }

  function onStill(file: File) {
    setPendingStill(file);
    setClearOnStill(false);
  }

  async function commitStill() {
    if (!pendingStill) return;
    const data = await fileToDataUrl(pendingStill, 1024);
    setStill(data);
    if (clearOnStill) setSlots({});
    setPendingStill(null);
    setCode("AA");
    setFrame(0);
    setError(null);
  }

  function slug(name: string) {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 24) || "sheet";
  }

  function upsertMember(member: CastMember) {
    const exists = cast.some((item) => item.id === member.id) || added.some((item) => item.id === member.id);
    const update = (list: CastMember[]) =>
      list.some((item) => item.id === member.id) ? list.map((item) => (item.id === member.id ? member : item)) : list;
    if (!exists) setAdded((prev) => [...prev, member]);
    else if (cast.some((item) => item.id === member.id)) setCast(update);
    else setAdded(update);
    setTab(`char:${member.id}`);
    setCode(Object.keys(member.slots)[0] ?? "AA");
  }

  async function ingestSheet(file: File, characterName: string, poseCode: string, rows: number, cols: number) {
    const data = await fileToDataUrl(file, 1800);
    const grid = await sliceGrid(data, rows, cols);
    const labels = Array.from({ length: rows }, (_, index) => `R${index + 1}`);
    const art = artFromGrid(grid, labels);
    if (!art) {
      setError("That sheet had no figure to cut out.");
      return;
    }
    const id = slug(characterName);
    const codeName = poseCode.toUpperCase();
    const existing = people.find((member) => member.id === id);
    if (existing?.slots[codeName]?.poster) {
      setDupAsk({ characterId: id, code: codeName, next: art, current: existing.slots[codeName].poster });
      setGridAsk(null);
      return;
    }
    const extras = existing?.extras ?? [];
    const member: CastMember = {
      id,
      title: existing?.title ?? characterName,
      extras: hasCode(codeName) || extras.includes(codeName) ? extras : [...extras, codeName],
      slots: { ...(existing?.slots ?? {}), [codeName]: art },
    };
    upsertMember(member);
    setGridAsk(null);
  }

  function onAddFile(file: File) {
    const parsed = parseSheetName(file.name);
    setGridAsk({
      file,
      character: parsed?.character ?? "",
      code: parsed?.code ?? "",
      rows: 6,
      cols: 8,
      unclear: !parsed,
    });
  }

  async function onPoseFile(file: File) {
    const data = await fileToDataUrl(file, 1024);
    const cut = (await cutSprite(data)) ?? data;
    setSlots((prev) => withStills(anims, { ...prev, [code]: { poster: cut, frames: [cut], directions: prev[code]?.directions ?? [] } }, false));
  }

  async function onSheetFile(file: File) {
    const target = family ?? upcoming;
    if (!target) return;
    const data = await fileToDataUrl(file, 1400);
    const pieces = await splitSheet(data, target.rows, target.cols, target.codes.length);
    setSlots((prev) => {
      const next = { ...prev };
      target.codes.forEach((slotCode, index) => {
        const piece = pieces[index];
        if (!piece) return;
        next[slotCode] = { poster: piece, frames: [piece], directions: [] };
      });
      return withStills(anims, next, false);
    });
  }

  async function exportPoster() {
    setError(null);
    try {
      const poster = await renderPoster({
        title: `${title} — ${anims.length} animations`,
        cells: anims.map((anim) => ({ code: anim.code, name: anim.name, src: slots[anim.code]?.poster })),
      });
      downloadDataUrl(poster, `${title.replace(/\s+/g, "-").toLowerCase()}-sprite-sheet.png`);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Could not export the poster.");
    }
  }

  async function exportZip() {
    setError(null);
    try {
      const poster = await renderPoster({
        title: `${title} — ${anims.length} animations`,
        cells: anims.map((anim) => ({ code: anim.code, name: anim.name, src: slots[anim.code]?.poster })),
      });
      const arts = anims.flatMap((anim) => {
        const art = slots[anim.code];
        return art ? [{ code: anim.code, name: anim.name, art }] : [];
      });
      const blob = await renderZip({ title, poster, slots: arts });
      downloadBlob(blob, `${title.replace(/\s+/g, "-").toLowerCase()}-frames.zip`);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Could not export the frames.");
    }
  }

  const studioActions = useMemo(() => {
    const result: Partial<Record<Fallout2ActionKey, StudioActionState>> = {};
    for (const key of Object.keys(FALLOUT2_HD_STANDARD.actionCodes) as Fallout2ActionKey[]) {
      const art = slots[FALLOUT2_HD_STANDARD.actionCodes[key]];
      if (!art) continue;
      const directions: StudioActionState["directions"] = {};
      FALLOUT2_DIRECTIONS.forEach((dir, index) => {
        const stored = art.facingFrames?.[dir]?.filter(Boolean);
        if (stored?.length) directions[dir] = stored;
        else if (dir === "SE" && art.frames.length > 0) directions.SE = art.frames;
        else if (art.directions[index]) directions[dir] = [art.directions[index]];
      });
      result[key] = { directions, frm: art.frm };
    }
    return result;
  }, [slots]);

  return (
    <main className="press">
      <div className="studio-bleed">
      <Fallout2StudioShell
        characterName={title}
        onCharacterNameChange={setTitle}
        prompt={note}
        onPromptChange={setNote}
        referencePreviewUrl={still}
        onUploadReference={(file) => void fileToDataUrl(file, 1024).then(setStill)}
        actions={studioActions}
        activeAction={activeAction}
        onSelectAction={setActiveAction}
        activeDirection={activeDirection}
        onSelectDirection={setActiveDirection}
        activeFrameIndex={activeFrameIndex}
        onSelectFrameIndex={setActiveFrameIndex}
        isGenerating={Boolean(busy)}
        onGenerateAction={(action, options) => void fillMissing(action, options)}
        onBatchGenerateMissing={(keys, options) => {
          void (async () => {
            for (const key of keys) {
              await fillMissing(key, { mirrorMode: options?.mirrorMode, frameCount: ACTION_FRAME_COUNTS[key] });
            }
          })();
        }}
        onMirrorOppositeFacings={(action) => mirrorAction(action)}
        onRegenerateSingleFrame={(action, dir, frameIndex) => void redoFrame(action, dir, frameIndex)}
        onApplyActionFrames={applyActionFrames}
        onImportFrm={(files) => {
          void (async () => {
            setBusy("import");
            setError(null);
            try {
              const result = await importFrmFiles(files);
              setSlots((prev) => ({ ...prev, ...result.slots }));
              if (result.prefix) setBaseCode(result.prefix);
              if (title === "New" && result.prefix) setTitle(result.prefix);
              const first = Object.keys(result.slots)[0];
              if (first) setCode(first);
              setNote((prev) => prev);
            } catch (importError) {
              setError(importError instanceof Error ? importError.message : "Could not open that FRM.");
            } finally {
              setBusy(null);
            }
          })();
        }}
        onExportZip={async ({ hdScale, onlyCompleted, fps }) => {
          try {
            const bytes = await buildFallout2ExportZip({
              critterName: baseCode || title,
              actions: studioActions,
              hdScale,
              onlyCompleted,
              fps,
            });
            const packed = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
            downloadBlob(new Blob([packed]), `${(baseCode || title || "critter").replace(/\s+/g, "")}_FO2.zip`);
          } catch (exportError) {
            setError(exportError instanceof Error ? exportError.message : "Could not export the Fallout zip.");
          }
        }}
      />
      </div>
      <header className="topbar">
        <div>
          <p className="wordmark">Critter Press</p>
          <p className="tagline">Add a still. It draws the action poses, plays them, and exports the sprite sheet.</p>
        </div>
        <p className="meta">
          {drawn} / {anims.length} drawn · {hasApiKey() ? "using your xAI key" : `${left} preview draws left`}
        </p>
      </header>
      <div className="layout">
        <section className="panel">
          <div className="still-row">
            <img src={still} alt="Source still" />
            <div>
              <p className="meta">1. Still</p>
              <button className="btn" type="button" onClick={() => stillInput.current?.click()}>
                <ImageUp size={16} aria-hidden /> {still ? "Replace still" : "Add still"}
              </button>
            </div>
          </div>
          <label className="field">
            <span>Sheet title</span>
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={48} />
          </label>
          <label className="field">
            <span>Keep this identity</span>
            <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={400} />
          </label>
          <div className="stage-row">
            <div className="stage">
              <span className="ground" />
              {shown ? <img src={shown} alt="" /> : <span className="ghost" />}
            </div>
            <aside className="compare">
              <label className="field">
                <span>Compare</span>
                <select value={compareId} onChange={(event) => setCompareId(event.target.value)}>
                  <optgroup label="Official samples">
                    {KITS.map((item) => (
                      <option key={item.id} value={item.id}>{item.title}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Loaded characters">
                    {people.map((member) => (
                      <option key={member.id} value={`char:${member.id}`}>{member.title}</option>
                    ))}
                  </optgroup>
                </select>
              </label>
              {compareId.startsWith("char:") ? (
                people.find((member) => `char:${member.id}` === compareId)?.slots[code]?.poster ? (
                  <img src={people.find((member) => `char:${member.id}` === compareId)?.slots[code]?.poster} alt="" />
                ) : (
                  <p className="meta">No {code} on that character.</p>
                )
              ) : (
                <img src={SAMPLES[compareId] ?? ""} alt="" />
              )}
            </aside>
          </div>
          <div className="facings">
            {(slot?.directions.length ? slot.directions : DIRECTIONS.map(() => "")).map((src, index) => {
              const label = ["SE", "E", "NE", "NW", "W", "SW"][index] ?? String(index + 1);
              return (
                <button
                  key={label + index}
                  type="button"
                  className={mode === "turn" && index === frame % Math.max(slot?.directions.length ?? 1, 1) ? "facing is-on" : "facing"}
                  onClick={() => {
                    setMode("turn");
                    setFrame(index);
                    setPlaying(false);
                  }}
                >
                  {src ? <img src={src} alt="" /> : <small>{label}</small>}
                </button>
              );
            })}
          </div>
          <p className="meta slot-meta">
            {mode === "reel" ? "3. Action animation" : `${selected.code} ${selected.name}`}
            {mode !== "reel" && family ? ` · ${family.title}` : ""}
          </p>
          <div className="actions">
            <button className="btn primary" type="button" disabled={Boolean(busy) || !ready} onClick={() => { setGenTarget(character?.id ?? "new"); setAskGen(true); }}>
              <Sparkles size={16} aria-hidden /> {busy ? `Drawing ${busy}` : "2. Generate missing"}
            </button>
            <button className="btn" type="button" disabled={Boolean(busy)} onClick={() => void redoSelected()}>
              Redo this cell
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => {
                setMode("act");
                setPlaying(true);
                setFrame(0);
              }}
            >
              <Play size={16} aria-hidden /> Loop action
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => {
                setMode("turn");
                setPlaying(true);
                setFrame(0);
              }}
            >
              Turn once
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => {
                setMode("reel");
                setPlaying(true);
                setFrame(0);
              }}
            >
              Play sheet
            </button>
            <button className="btn" type="button" onClick={() => setPlaying((value) => !value)}>
              {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />} {playing ? "Pause" : "Play"}
            </button>
            <label className="speed">
              Speed
              <input type="range" min={2} max={10} value={fps} onChange={(event) => setFps(Number(event.target.value))} />
              <span>{fps}</span>
            </label>
            <button className="btn primary" type="button" disabled={drawn === 0 || tab !== "new"} onClick={() => void exportPoster()}>
              <Download size={16} aria-hidden /> 4. Export New sheet
            </button>
          </div>
          <div className="actions">
            <button className="btn" type="button" disabled={Boolean(busy)} onClick={() => void draw("pose")}>
              This pose
            </button>
            <button className="btn" type="button" disabled={Boolean(busy)} onClick={() => void draw("cycle")}>
              4-frame cycle
            </button>
            <button className="btn" type="button" onClick={() => addInput.current?.click()}>
              Add sheet
            </button>
            <button className="btn" type="button" disabled={!slot} onClick={() => {
              if (!slot) return;
              setSlots((prev) => ({ ...prev, [code]: slot }));
              setTab("new");
            }}>
              Copy pose to New
            </button>
            <button className="btn" type="button" onClick={() => sheetInput.current?.click()} disabled={!family}>
              Upload row
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => setSlots((prev) => withStills(anims, prev, true))}
            >
              Copy stills
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => setSlots((prev) => ({ ...prev, [code]: null }))}
            >
              Clear cell
            </button>
            <button className="btn" type="button" onClick={() => void exportZip()}>
              Frame zip
            </button>
          </div>
          {error ? <p className="alert" role="alert">{error}</p> : null}
          <p className="meta slot-meta">
            {selected.code} {selected.name}
            {family ? ` · ${family.title}` : ""}
            {selected.stillOf ? ` · copies ${selected.stillOf}` : ""}
          </p>
        </section>
        <section>
          <div className="tabs" role="tablist">
            <div className={tab === "new" ? "tab is-on" : "tab"}>
              <button type="button" role="tab" aria-selected={tab === "new"} onClick={() => setTab("new")}>
                New
              </button>
              <input
                aria-label="Name this sheet"
                value={title}
                maxLength={48}
                onChange={(event) => setTitle(event.target.value)}
                onFocus={() => setTab("new")}
              />
            </div>
            {KITS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={tab === item.id ? "tab is-on" : "tab"}
                onClick={() => setTab(item.id)}
              >
                {item.title}
              </button>
            ))}
            {people.map((member) => (
              <button
                key={member.id}
                type="button"
                role="tab"
                aria-selected={tab === `char:${member.id}`}
                className={tab === `char:${member.id}` ? "tab is-on" : "tab"}
                onClick={() => {
                  setTab(`char:${member.id}`);
                  setPlaying(false);
                  setFrame(0);
                }}
              >
                {member.title}
              </button>
            ))}
          </div>
          {character || tab === "new" ? (
            <>
              <div className="sheet-head">
                <h1>
                  {character ? character.title : title || "New"} — {viewAnims.length} animations
                </h1>
                <p className="meta">{character ? "Loaded picture sheet" : sheet.title}</p>
              </div>
              <div className="sheet-scroll">
                <div className="pose-grid">
                  {viewAnims.map((anim) => {
                    const art = viewSlots[anim.code];
                    const row = familyOf(anim.code, sheet.families);
                    const active = anim.code === code;
                    const painting = Boolean(busy && row && busy.startsWith(row.title));
                    return (
                      <button
                        key={anim.code}
                        id={`cell-${anim.code}`}
                        type="button"
                        className={active ? "cell is-on" : painting ? "cell is-busy" : "cell"}
                        onClick={() => {
                          const turns = (art?.frames.length ?? 0) <= 1 && (art?.directions.length ?? 0) > 1;
                          setCode(anim.code);
                          setFrame(0);
                          setMode(turns ? "turn" : "act");
                          setPlaying(Boolean(art));
                        }}
                      >
                        <span className="sprite">{art ? <img src={art.poster} alt="" /> : <span className="ghost" />}</span>
                        <span className="code">{anim.code}</span>
                        <span className="name">{anim.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <figure className="sample">
              <img src={SAMPLES[tab] ?? ""} alt={sheet.title} />
              <figcaption className="meta">{sheet.title} sample. Copy puts this picture on the selected New cell.</figcaption>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  const src = SAMPLES[tab];
                  if (!src) return;
                  setSlots((prev) => ({ ...prev, [code]: { poster: src, frames: [src], directions: [] } }));
                  setTab("new");
                }}
              >
                Copy onto New
              </button>
            </figure>
          )}
        </section>
      </div>
      <input
        ref={stillInput}
        className="file"
        type="file"
        accept="image/*"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void onStill(file);
          event.target.value = "";
        }}
      />
      <input
        ref={poseInput}
        className="file"
        type="file"
        accept="image/*"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void onPoseFile(file);
          event.target.value = "";
        }}
      />
      <input
        ref={sheetInput}
        className="file"
        type="file"
        accept="image/*"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void onSheetFile(file);
          event.target.value = "";
        }}
      />
      <input
        ref={addInput}
        className="file"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onAddFile(file);
          event.target.value = "";
        }}
      />
      {pendingStill ? (
        <div className="ask">
          <p>Replace the still?</p>
          <label className="check">
            <input type="checkbox" checked={clearOnStill} onChange={(event) => setClearOnStill(event.target.checked)} />
            Also clear frames already drawn
          </label>
          <button className="btn primary" type="button" onClick={() => void commitStill()}>Replace</button>
          <button className="btn" type="button" onClick={() => setPendingStill(null)}>Cancel</button>
        </div>
      ) : null}
      {askGen ? (
        <div className="ask">
          <p>Fill which tab?</p>
          <label className="field">
            <span>Tab</span>
            <select value={genTarget} onChange={(event) => setGenTarget(event.target.value)}>
              <option value="new">{title || "New"}</option>
              {people.map((member) => (
                <option key={member.id} value={member.id}>{member.title}</option>
              ))}
            </select>
          </label>
          {genTarget === "new" ? (
            <label className="field">
              <span>Reference</span>
              <select value={genRef} onChange={(event) => setGenRef(event.target.value)}>
                <option value="still">The still</option>
                {people.map((member) => (
                  <option key={member.id} value={member.id}>{member.title}</option>
                ))}
              </select>
            </label>
          ) : null}
          <button className="btn primary" type="button" onClick={() => void makeSheet()}>Generate missing</button>
          <button className="btn" type="button" onClick={() => setAskGen(false)}>Cancel</button>
        </div>
      ) : null}
      {gridAsk ? (
        <div className="ask">
          <p>{gridAsk.unclear ? "This name is unclear. Name the character and the pose." : "How is this sheet split?"}</p>
          {gridAsk.unclear ? (
            <>
              <label className="field"><span>Character</span><input value={gridAsk.character} onChange={(event) => setGridAsk({ ...gridAsk, character: event.target.value })} /></label>
              <label className="field"><span>Pose code</span><input value={gridAsk.code} maxLength={4} onChange={(event) => setGridAsk({ ...gridAsk, code: event.target.value.toUpperCase() })} /></label>
            </>
          ) : (
            <p className="meta">{gridAsk.character} · {gridAsk.code}</p>
          )}
          <label className="field"><span>Direction rows</span><input type="number" min={1} max={8} value={gridAsk.rows} onChange={(event) => setGridAsk({ ...gridAsk, rows: Number(event.target.value) })} /></label>
          <label className="field"><span>Frames in each row</span><input type="number" min={1} max={24} value={gridAsk.cols} onChange={(event) => setGridAsk({ ...gridAsk, cols: Number(event.target.value) })} /></label>
          <button className="btn primary" type="button" onClick={() => void ingestSheet(gridAsk.file, gridAsk.character, gridAsk.code, gridAsk.rows, gridAsk.cols)}>Load</button>
          <button className="btn" type="button" onClick={() => setGridAsk(null)}>Cancel</button>
        </div>
      ) : null}
      {dupAsk ? (
        <div className="ask">
          <p>Two pictures for {dupAsk.code}. Tap the one to keep.</p>
          <div className="dup">
            <button type="button" onClick={() => setDupAsk(null)}><img src={dupAsk.current} alt="" /><span>Keep current</span></button>
            <button type="button" onClick={() => {
              const member = people.find((item) => item.id === dupAsk.characterId);
              if (member) writeMember(member.id, { ...member.slots, [dupAsk.code]: dupAsk.next });
              setDupAsk(null);
            }}><img src={dupAsk.next.poster} alt="" /><span>Use the new one</span></button>
          </div>
        </div>
      ) : null}
    </main>
  );
}
