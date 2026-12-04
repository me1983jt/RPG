import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  FALLOUT2_DIRECTIONS,
  FALLOUT2_HD_STANDARD,
  MIRROR_DIRECTION_MAP,
  type Fallout2ActionKey,
  type Fallout2Direction,
} from "@/lib/fallout2-hd";
import type { SlotFrmMeta } from "@/lib/raster";
import { getApiKey, hasApiKey, maskApiKey, setApiKey } from "@/lib/settings";
import {
  generateFullCritterBatch,
  generateProceduralActionAllDirs,
  type CritterAppearance,
  type OutfitPreset,
  type WeaponPreset,
} from "@/lib/procedural-critter";
import {
  importIndividualFrameFiles,
  importLocalSpriteSheet,
  mapSheetToDirections,
  mirrorFramesHorizontally,
  nudgeFramePixels,
} from "@/lib/local-sprite-importer";

export interface StudioActionState {
  directions: Partial<Record<Fallout2Direction, string[]>>;
  frm?: SlotFrmMeta;
}

export interface Fallout2StudioShellProps {
  characterName: string;
  onCharacterNameChange?: (name: string) => void;
  prompt: string;
  onPromptChange?: (prompt: string) => void;
  referencePreviewUrl?: string;
  onUploadReference?: (file: File) => void;
  actions: Partial<Record<Fallout2ActionKey, StudioActionState>>;
  activeAction: Fallout2ActionKey;
  onSelectAction: (action: Fallout2ActionKey) => void;
  activeDirection: Fallout2Direction;
  onSelectDirection: (dir: Fallout2Direction) => void;
  activeFrameIndex: number;
  onSelectFrameIndex: (index: number) => void;
  isGenerating?: boolean;
  onGenerateAction: (action: Fallout2ActionKey, options?: { mirrorMode?: boolean; frameCount?: number }) => void;
  onBatchGenerateMissing?: (keys: Fallout2ActionKey[], options?: { mirrorMode?: boolean }) => void;
  onMirrorOppositeFacings?: (action: Fallout2ActionKey) => void;
  onRegenerateSingleFrame?: (action: Fallout2ActionKey, dir: Fallout2Direction, frameIndex: number) => void;
  onImportFrm?: (files: File[]) => void;
  onApplyActionFrames?: (
    action: Fallout2ActionKey,
    directions: Partial<Record<Fallout2Direction, string[]>>,
  ) => void;
  onExportZip: (options: { hdScale: boolean; onlyCompleted: boolean; fps?: number }) => void;
  leftExtraSlot?: ReactNode;
  advancedSettingsSlot?: ReactNode;
}

type CategoryKey = "movement" | "combat" | "reactions";

interface ActionItem {
  key: Fallout2ActionKey;
  label: string;
  code: string;
  category: CategoryKey;
}

const ACTION_ITEMS: ActionItem[] = [
  { key: "idle", label: "Idle / Stand", code: "AA", category: "movement" },
  { key: "walk", label: "Walk Cycle", code: "AB", category: "movement" },
  { key: "run", label: "Run Cycle", code: "AT", category: "movement" },
  { key: "dodge", label: "Dodge", code: "AN", category: "movement" },
  { key: "punch", label: "Punch", code: "AQ", category: "combat" },
  { key: "meleeSwing", label: "Knife Swing", code: "DG", category: "combat" },
  { key: "meleeThrust", label: "Knife Thrust", code: "DF", category: "combat" },
  { key: "pistolAim", label: "Pistol Aim", code: "HH", category: "combat" },
  { key: "pistolFire", label: "Pistol Fire", code: "HJ", category: "combat" },
  { key: "rifleAim", label: "Rifle Aim", code: "JH", category: "combat" },
  { key: "rifleFire", label: "Rifle Fire", code: "JJ", category: "combat" },
  { key: "hitFront", label: "Take Hit", code: "AO", category: "reactions" },
  { key: "deathBack", label: "Death (Back)", code: "BA", category: "reactions" },
  { key: "deathForward", label: "Death (Fwd)", code: "BB", category: "reactions" },
];

const HEX_POSITIONS: Record<Fallout2Direction, string> = {
  NE: "top-2 right-6",
  E: "top-1/2 -translate-y-1/2 right-1",
  SE: "bottom-2 right-6",
  SW: "bottom-2 left-6",
  W: "top-1/2 -translate-y-1/2 left-1",
  NW: "top-2 left-6",
};

const TABS: { key: CategoryKey; label: string }[] = [
  { key: "movement", label: "Movement" },
  { key: "combat", label: "Combat" },
  { key: "reactions", label: "Reactions" },
];

export function Fallout2StudioShell({
  characterName,
  onCharacterNameChange,
  prompt,
  onPromptChange,
  referencePreviewUrl,
  onUploadReference,
  actions,
  activeAction,
  onSelectAction,
  activeDirection,
  onSelectDirection,
  activeFrameIndex,
  onSelectFrameIndex,
  isGenerating = false,
  onGenerateAction,
  onBatchGenerateMissing,
  onMirrorOppositeFacings,
  onRegenerateSingleFrame,
  onImportFrm,
  onApplyActionFrames,
  onExportZip,
  leftExtraSlot,
  advancedSettingsSlot,
}: Fallout2StudioShellProps) {
  const [activeTab, setActiveTab] = useState<CategoryKey>("movement");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showFrmCodes, setShowFrmCodes] = useState(false);
  const [showHexOverlay, setShowHexOverlay] = useState(true);
  const [zoom, setZoom] = useState<1 | 2 | 3>(2);
  const [exportOpen, setExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hdScale, setHdScale] = useState(false);
  const [onlyCompleted, setOnlyCompleted] = useState(true);
  const [keyDraft, setKeyDraft] = useState("");
  const [keySaved, setKeySaved] = useState(hasApiKey());
  const [keyNote, setKeyNote] = useState(hasApiKey() ? `Saved key ${maskApiKey()}` : "No key saved yet");
  const frmInput = useRef<HTMLInputElement>(null);
  const [appearance, setAppearance] = useState<CritterAppearance>({
    outfit: "vault",
    weapon: "pistol",
    primaryColor: "#1D4ED8",
    secondaryColor: "#FACC15",
    skinColor: "#E0A982",
  });
  const [sheetCols, setSheetCols] = useState(6);
  const [sheetRows, setSheetRows] = useState(1);
  const [importMode, setImportMode] = useState<"active-dir" | "all-6-dirs">("all-6-dirs");
  const [stripBlueBg, setStripBlueBg] = useState(true);
  const [offlineNote, setOfflineNote] = useState("");
  const [showOnionSkin, setShowOnionSkin] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [fps, setFps] = useState(10);

  const visibleActions = useMemo(() => ACTION_ITEMS.filter((item) => item.category === activeTab), [activeTab]);
  const currentItem = ACTION_ITEMS.find((item) => item.key === activeAction);
  const currentFrames = actions[activeAction]?.directions?.[activeDirection] ?? [];
  const safeFrameIndex = currentFrames.length > 0 ? activeFrameIndex % currentFrames.length : 0;
  const activeFrameUrl = currentFrames[safeFrameIndex] ?? currentFrames[0] ?? "";
  const oppositeDir = MIRROR_DIRECTION_MAP[activeDirection];

  const onionFrameUrl = useMemo(() => {
    if (!showOnionSkin) return "";
    if (currentFrames.length > 1 && safeFrameIndex > 0) return currentFrames[safeFrameIndex - 1] ?? "";
    if (activeAction !== "idle") return actions.idle?.directions?.[activeDirection]?.[0] ?? "";
    return "";
  }, [showOnionSkin, currentFrames, safeFrameIndex, activeAction, actions.idle, activeDirection]);

  const completedActionCount = useMemo(() => {
    return ACTION_ITEMS.filter((item) => {
      const dirs = actions[item.key]?.directions;
      if (!dirs) return false;
      return FALLOUT2_DIRECTIONS.every((dir) => (dirs[dir]?.length ?? 0) > 0);
    }).length;
  }, [actions]);

  function applyFrames(
    action: Fallout2ActionKey,
    directions: Partial<Record<Fallout2Direction, string[]>>,
    options?: { resetFrame?: boolean },
  ) {
    if (!onApplyActionFrames) {
      setOfflineNote("This build cannot store those frames.");
      return;
    }
    onApplyActionFrames(action, directions);
    if (options?.resetFrame !== false) onSelectFrameIndex(0);
  }

  function handleGenerateOffline(targetAction: Fallout2ActionKey) {
    const generated = generateProceduralActionAllDirs({ appearance, action: targetAction });
    applyFrames(targetAction, generated);
    const dirs = Object.keys(generated).length;
    const frames = generated.SE?.length ?? 0;
    setOfflineNote(`Offline ${targetAction}: ${dirs} facings, ${frames} frame${frames === 1 ? "" : "s"} each.`);
  }

  function handleGenerateAllOffline() {
    const batch = generateFullCritterBatch(appearance);
    for (const item of ACTION_ITEMS) {
      applyFrames(item.key, batch[item.key].directions);
    }
    setOfflineNote("Offline builder filled all 14 actions in all 6 facings.");
  }

  async function handleMirrorToOppositeFacing() {
    if (!currentFrames.length) return;
    try {
      const mirrored = await mirrorFramesHorizontally(currentFrames);
      applyFrames(activeAction, { [oppositeDir]: mirrored });
      onSelectDirection(oppositeDir);
      setOfflineNote(`Mirrored ${activeDirection} into ${oppositeDir}.`);
    } catch (error) {
      setOfflineNote(error instanceof Error ? error.message : "Could not mirror that facing.");
    }
  }

  async function handleNudgeCurrentFrame(dx: number, dy: number) {
    if (!activeFrameUrl || !currentFrames.length) return;
    try {
      const nudged = await nudgeFramePixels(activeFrameUrl, dx, dy);
      const next = [...currentFrames];
      next[safeFrameIndex] = nudged;
      applyFrames(activeAction, { [activeDirection]: next }, { resetFrame: false });
    } catch (error) {
      setOfflineNote(error instanceof Error ? error.message : "Could not nudge that frame.");
    }
  }

  useEffect(() => {
    if (!isPlaying || currentFrames.length <= 1) return;
    const interval = window.setInterval(() => {
      onSelectFrameIndex((safeFrameIndex + 1) % currentFrames.length);
    }, Math.max(40, Math.round(1000 / Math.max(1, fps))));
    return () => window.clearInterval(interval);
  }, [isPlaying, fps, currentFrames.length, safeFrameIndex, onSelectFrameIndex]);

  useEffect(() => {
    if (currentFrames.length <= 1 && isPlaying) setIsPlaying(false);
  }, [currentFrames.length, isPlaying]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (settingsOpen || exportOpen) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "ArrowLeft" || event.key === "ArrowRight") {
        if (!activeFrameUrl) return;
        event.preventDefault();
        const step = event.shiftKey ? 5 : 1;
        const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
        const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
        void handleNudgeCurrentFrame(dx, dy);
      } else if (event.key === "q" || event.key === "Q") {
        const idx = FALLOUT2_DIRECTIONS.indexOf(activeDirection);
        onSelectDirection(FALLOUT2_DIRECTIONS[(idx + 5) % 6]);
        onSelectFrameIndex(0);
      } else if (event.key === "e" || event.key === "E") {
        const idx = FALLOUT2_DIRECTIONS.indexOf(activeDirection);
        onSelectDirection(FALLOUT2_DIRECTIONS[(idx + 1) % 6]);
        onSelectFrameIndex(0);
      } else if (event.key === " ") {
        if (currentFrames.length > 1) {
          event.preventDefault();
          setIsPlaying((value) => !value);
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  async function handleImportSheet(file: File) {
    if (/\.(frm|zip)$/i.test(file.name)) {
      if (onImportFrm) {
        onImportFrm([file]);
        setOfflineNote(`Imported ${file.name} with the proven FRM reader.`);
      } else {
        setOfflineNote("This build cannot import FRM files here.");
      }
      return;
    }
    try {
      const grid = await importLocalSpriteSheet({
        file,
        columns: sheetCols,
        rows: sheetRows,
        stripBlueBg,
      });
      if (importMode === "all-6-dirs") {
        const layout =
          sheetRows === 6 && sheetCols !== 6 ? "rows-are-directions" : "columns-are-directions";
        const mapped = mapSheetToDirections(grid, layout);
        applyFrames(activeAction, mapped);
        setOfflineNote(`Imported ${file.name} across ${Object.keys(mapped).length} facings.`);
      } else {
        applyFrames(activeAction, { [activeDirection]: grid.flat() });
        setOfflineNote(`Imported ${file.name} into ${activeDirection} (${grid.flat().length} frames).`);
      }
    } catch (error) {
      setOfflineNote(error instanceof Error ? error.message : "Could not slice that PNG sheet.");
    }
  }

  async function handleImportMultipleFiles(files: FileList | File[]) {
    const list = Array.from(files);
    const frms = list.filter((file) => /\.(frm|zip)$/i.test(file.name));
    const images = list.filter((file) => !/\.(frm|zip)$/i.test(file.name));
    try {
      if (frms.length && onImportFrm) {
        onImportFrm(frms);
        setOfflineNote(`Imported ${frms.length} FRM file${frms.length === 1 ? "" : "s"} with the proven reader.`);
      }
      if (!images.length) return;
      const frames = await importIndividualFrameFiles(images, stripBlueBg);
      if (!frames.length) return;
      applyFrames(activeAction, { [activeDirection]: frames });
      setOfflineNote(`Imported ${frames.length} PNG frames into ${activeDirection}.`);
    } catch (error) {
      setOfflineNote(error instanceof Error ? error.message : "Could not import those frames.");
    }
  }

  function statusColor(key: Fallout2ActionKey) {
    const dirs = actions[key]?.directions;
    if (!dirs) return "bg-zinc-700";
    const filled = FALLOUT2_DIRECTIONS.filter((dir) => (dirs[dir]?.length ?? 0) > 0).length;
    if (filled === 6) return "bg-emerald-400";
    if (filled > 0) return "bg-amber-400";
    return "bg-zinc-700";
  }

  return (
    <div className="flex h-screen w-full flex-col bg-zinc-950 text-zinc-100 select-none">
      <header className="flex h-14 items-center justify-between border-b border-zinc-800 bg-zinc-900/90 px-4">
        <div className="flex items-center gap-3">
          <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-semibold tracking-wider text-amber-400 uppercase">
            FO2 Studio
          </span>
          <input
            type="text"
            value={characterName}
            onChange={(event) => onCharacterNameChange?.(event.target.value)}
            placeholder="Critter Name..."
            className="w-44 rounded border border-transparent bg-transparent px-2 py-1 text-sm font-medium text-zinc-100 hover:border-zinc-700 focus:border-amber-500 focus:bg-zinc-950 focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-zinc-400">
            {completedActionCount} / {ACTION_ITEMS.length} Actions Ready
          </span>
          <button
            type="button"
            onClick={handleGenerateAllOffline}
            className="rounded border border-emerald-500/50 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
          >
            Generate All 14 Actions
          </button>
          <button
            type="button"
            onClick={() => setShowFrmCodes((value) => !value)}
            className={`rounded border px-2.5 py-1 text-xs transition ${
              showFrmCodes
                ? "border-amber-500/50 bg-amber-500/10 text-amber-300"
                : "border-zinc-700 bg-zinc-800 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            FRM Codes
          </button>
          <button
            type="button"
            onClick={() => frmInput.current?.click()}
            className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-zinc-700"
          >
            Import FRM
          </button>
          <input
            ref={frmInput}
            type="file"
            accept=".frm,.FRM,.zip,application/zip"
            multiple
            className="hidden"
            onChange={(event) => {
              const files = event.target.files ? Array.from(event.target.files) : [];
              if (files.length && onImportFrm) onImportFrm(files);
              event.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => {
              setKeyDraft("");
              setSettingsOpen(true);
            }}
            className={`rounded border px-2.5 py-1.5 text-xs ${
              keySaved
                ? "border-emerald-700 bg-emerald-900/40 text-emerald-200"
                : "border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
            }`}
          >
            Settings
          </button>
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="rounded bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 shadow hover:bg-amber-400"
          >
            Export FRM Zip
          </button>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-[270px_1fr_290px] overflow-hidden">
        <aside className="flex flex-col gap-4 overflow-y-auto border-r border-zinc-800 bg-zinc-900/40 p-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">Base Reference Image</label>
            <div className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-900 p-2.5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded border border-zinc-800 bg-zinc-950">
                {referencePreviewUrl ? (
                  <img src={referencePreviewUrl} alt="Reference" className="h-full w-full object-contain" />
                ) : (
                  <span className="text-[10px] text-zinc-500">No Image</span>
                )}
              </div>
              <label className="cursor-pointer rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700">
                Upload Still
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file && onUploadReference) onUploadReference(file);
                    event.target.value = "";
                  }}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">Character & Armor Prompt</label>
            <textarea
              rows={4}
              value={prompt}
              onChange={(event) => onPromptChange?.(event.target.value)}
              placeholder="Describe armor, weapon, colors..."
              className="w-full resize-none rounded-lg border border-zinc-800 bg-zinc-900 p-2.5 text-xs leading-relaxed text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div data-testid="png-importer" className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-3">
            <h2 className="text-xs font-semibold tracking-wide text-amber-400 uppercase">FRM / PNG importer</h2>
            <p className="mt-1 text-[11px] text-zinc-400">
              Open native Fallout 2 .FRM files, a PNG sprite sheet, or loose PNG frames. No internet needed.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <label className="flex flex-col gap-1 text-zinc-400">
                <span>Columns</span>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={sheetCols}
                  onChange={(event) => setSheetCols(Math.max(1, Number(event.target.value)))}
                  className="rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-zinc-400">
                <span>Rows</span>
                <input
                  type="number"
                  min={1}
                  max={16}
                  value={sheetRows}
                  onChange={(event) => setSheetRows(Math.max(1, Number(event.target.value)))}
                  className="rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-100"
                />
              </label>
            </div>
            <div className="mt-2.5 space-y-1.5 text-xs text-zinc-300">
              <select
                value={importMode}
                onChange={(event) => setImportMode(event.target.value as "active-dir" | "all-6-dirs")}
                className="w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200"
              >
                <option value="active-dir">Load into active facing ({activeDirection})</option>
                <option value="all-6-dirs">Map 6 cols/rows across all 6 facings</option>
              </select>
              <label className="flex items-center gap-2 pt-1 text-[11px] text-zinc-400">
                <input
                  type="checkbox"
                  checked={stripBlueBg}
                  onChange={(event) => setStripBlueBg(event.target.checked)}
                  className="accent-amber-500"
                />
                Auto-remove #0000FF blue background
              </label>
            </div>
            <div className="mt-3 flex flex-col gap-2">
              <label className="cursor-pointer rounded-lg border border-amber-500/40 bg-amber-500/15 py-2 text-center text-xs font-medium text-amber-300 hover:bg-amber-500/25">
                Import .FRM / Sprite Sheet
                <input
                  data-testid="import-png-sheet"
                  type="file"
                  accept=".frm,.FRM,.zip,image/png,image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void handleImportSheet(file);
                    event.target.value = "";
                  }}
                />
              </label>
              <label className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-800 py-1.5 text-center text-xs text-zinc-200 hover:bg-zinc-700">
                Import Multiple Frame Files
                <input
                  type="file"
                  accept=".frm,.FRM,.zip,image/png,image/*"
                  multiple
                  className="hidden"
                  onChange={(event) => {
                    if (event.target.files?.length) void handleImportMultipleFiles(event.target.files);
                    event.target.value = "";
                  }}
                />
              </label>
            </div>
          </div>

          <div data-testid="offline-generator" className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-3">
            <h2 className="text-xs font-semibold tracking-wide text-emerald-400 uppercase">Offline sprite builder</h2>
            <p className="mt-1 text-[11px] text-zinc-400">
              Generate 2.5D shaded Fallout sprites on this device. No API key and no internet.
            </p>
            <div className="mt-3 space-y-2.5 text-xs">
              <label className="block text-zinc-400">
                Armor / Outfit
                <select
                  value={appearance.outfit}
                  onChange={(event) => setAppearance((prev) => ({ ...prev, outfit: event.target.value as OutfitPreset }))}
                  className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-zinc-100"
                >
                  <option value="vault">Vault 13 Jumpsuit</option>
                  <option value="leather">Leather Armor</option>
                  <option value="combat">Combat Armor</option>
                  <option value="power">T-51b Power Armor</option>
                </select>
              </label>
              <label className="block text-zinc-400">
                Equipped Weapon
                <select
                  value={appearance.weapon}
                  onChange={(event) => setAppearance((prev) => ({ ...prev, weapon: event.target.value as WeaponPreset }))}
                  className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-zinc-100"
                >
                  <option value="unarmed">Unarmed</option>
                  <option value="knife">Combat Knife</option>
                  <option value="pistol">10mm Pistol</option>
                  <option value="rifle">Hunting Rifle</option>
                </select>
              </label>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <label className="flex flex-col items-center gap-1 text-[11px] text-zinc-400">
                  Primary
                  <input
                    type="color"
                    value={appearance.primaryColor}
                    onChange={(event) => setAppearance((prev) => ({ ...prev, primaryColor: event.target.value }))}
                    className="h-7 w-full cursor-pointer rounded border border-zinc-700 bg-zinc-950"
                  />
                </label>
                <label className="flex flex-col items-center gap-1 text-[11px] text-zinc-400">
                  Trim
                  <input
                    type="color"
                    value={appearance.secondaryColor}
                    onChange={(event) => setAppearance((prev) => ({ ...prev, secondaryColor: event.target.value }))}
                    className="h-7 w-full cursor-pointer rounded border border-zinc-700 bg-zinc-950"
                  />
                </label>
                <label className="flex flex-col items-center gap-1 text-[11px] text-zinc-400">
                  Skin
                  <input
                    type="color"
                    value={appearance.skinColor}
                    onChange={(event) => setAppearance((prev) => ({ ...prev, skinColor: event.target.value }))}
                    className="h-7 w-full cursor-pointer rounded border border-zinc-700 bg-zinc-950"
                  />
                </label>
              </div>
              <button
                data-testid="generate-offline"
                type="button"
                onClick={() => handleGenerateOffline(activeAction)}
                className="w-full rounded bg-emerald-600 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-500"
              >
                Generate offline ({currentItem?.label ?? activeAction})
              </button>
              <button
                type="button"
                onClick={handleGenerateAllOffline}
                className="w-full rounded border border-zinc-700 px-3 py-2 text-xs text-zinc-200 hover:bg-zinc-800"
              >
                Generate all 14 actions offline
              </button>
              {offlineNote ? <p className="text-[11px] leading-4 text-zinc-400">{offlineNote}</p> : null}
            </div>
          </div>

          {leftExtraSlot}

          <div className="border-t border-zinc-800 pt-3">
            <button
              type="button"
              onClick={() => setShowAdvanced((value) => !value)}
              className="flex w-full items-center justify-between text-xs font-medium text-zinc-400 hover:text-zinc-200"
            >
              <span>Advanced Settings</span>
              <span>{showAdvanced ? "−" : "+"}</span>
            </button>
            {showAdvanced && (
              <div className="mt-3 space-y-2 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-xs text-zinc-400">
                <div className="flex justify-between">
                  <span>Grid Cell:</span>
                  <span className="text-zinc-200">
                    {FALLOUT2_HD_STANDARD.cellWidth}×{FALLOUT2_HD_STANDARD.cellHeight}px
                  </span>
                </div>
                {advancedSettingsSlot}
              </div>
            )}
          </div>
        </aside>

        <main className="relative flex flex-col justify-between bg-zinc-950 p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-zinc-400">
              {currentItem?.label ?? activeAction}
              {showFrmCodes ? ` · ${currentItem?.code}` : ""} · {activeDirection}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowOnionSkin((value) => !value)}
                className={`rounded border px-2 py-1 text-xs ${
                  showOnionSkin ? "border-amber-500/50 text-amber-300" : "border-zinc-700 text-zinc-400"
                }`}
              >
                Onion
              </button>
              <button
                type="button"
                onClick={() => setShowHexOverlay((value) => !value)}
                className={`rounded border px-2 py-1 text-xs ${
                  showHexOverlay ? "border-amber-500/50 text-amber-300" : "border-zinc-700 text-zinc-400"
                }`}
              >
                Hex
              </button>
              {([1, 2, 3] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setZoom(level)}
                  className={`rounded border px-2 py-1 text-xs ${
                    zoom === level ? "border-amber-500 bg-amber-500 text-zinc-950" : "border-zinc-700 text-zinc-300"
                  }`}
                >
                  {level}×
                </button>
              ))}
            </div>
          </div>

          <div className="relative mx-auto flex h-[420px] w-full max-w-xl items-center justify-center">
            {showHexOverlay && (
              <div
                aria-hidden
                className="absolute bottom-16 h-28 w-48 border border-zinc-700 bg-zinc-900/80"
                style={{ transform: "rotateX(58deg) rotateZ(45deg)" }}
              />
            )}
            {onionFrameUrl && onionFrameUrl !== activeFrameUrl ? (
              <img
                src={onionFrameUrl}
                alt=""
                className="absolute z-10 object-contain pointer-events-none"
                style={{ height: FALLOUT2_HD_STANDARD.cellHeight * zoom, opacity: 0.25 }}
              />
            ) : null}
            {activeFrameUrl ? (
              <img
                src={activeFrameUrl}
                alt=""
                className="relative z-10 object-contain"
                style={{ height: FALLOUT2_HD_STANDARD.cellHeight * zoom }}
              />
            ) : (
              <p className="relative z-10 text-sm text-zinc-500">No frame yet</p>
            )}
            {FALLOUT2_DIRECTIONS.map((dir) => {
              const ready = (actions[activeAction]?.directions?.[dir]?.length ?? 0) > 0;
              const selected = dir === activeDirection;
              return (
                <button
                  key={dir}
                  type="button"
                  onClick={() => {
                    onSelectDirection(dir);
                    onSelectFrameIndex(0);
                  }}
                  className={`absolute z-20 rounded border px-2 py-1 text-[11px] font-semibold ${HEX_POSITIONS[dir]} ${
                    selected
                      ? "border-amber-400 bg-amber-500 text-zinc-950"
                      : ready
                        ? "border-emerald-700 bg-zinc-900 text-emerald-300"
                        : "border-zinc-700 bg-zinc-900 text-zinc-400"
                  }`}
                >
                  {dir}
                </button>
              );
            })}
          </div>

          <p className="text-[10px] text-zinc-500">
            Arrows nudge 1px (Shift 5). Q/E rotate facing. Space plays the cycle.
          </p>
          <div className="flex items-end justify-between gap-3">
            <div className="flex gap-2 overflow-x-auto">
              {currentFrames.length === 0 ? (
                <span className="text-xs text-zinc-500">This facing is empty.</span>
              ) : (
                currentFrames.map((src, index) => (
                  <button
                    key={`${src}-${index}`}
                    type="button"
                    onClick={() => onSelectFrameIndex(index)}
                    className={`h-16 w-12 shrink-0 overflow-hidden rounded border bg-zinc-900 ${
                      index === activeFrameIndex ? "border-amber-400" : "border-zinc-800"
                    }`}
                  >
                    <img src={src} alt="" className="h-full w-full object-contain object-bottom" />
                  </button>
                ))
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={currentFrames.length <= 1}
                onClick={() => setIsPlaying((value) => !value)}
                className="rounded border border-zinc-700 px-3 py-1.5 text-xs text-zinc-200 disabled:opacity-40"
              >
                {isPlaying ? "Pause" : "Play"}
              </button>
              <label className="flex items-center gap-1 text-[11px] text-zinc-400">
                FPS
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={fps}
                  onChange={(event) => setFps(Math.max(1, Math.min(30, Number(event.target.value) || 10)))}
                  className="w-12 rounded border border-zinc-700 bg-zinc-950 px-1 py-1 text-xs text-zinc-100"
                />
              </label>
              <button
                type="button"
                disabled={isGenerating || !onRegenerateSingleFrame}
                onClick={() => onRegenerateSingleFrame?.(activeAction, activeDirection, activeFrameIndex)}
                className="rounded border border-zinc-700 px-3 py-1.5 text-xs text-zinc-200 disabled:opacity-40"
              >
                {isGenerating ? "Drawing..." : "Redo frame"}
              </button>
            </div>
          </div>
        </main>

        <aside className="flex flex-col gap-3 overflow-y-auto border-l border-zinc-800 bg-zinc-900/40 p-4">
          <div className="grid grid-cols-3 gap-1">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`rounded px-1 py-1 text-[11px] ${
                  activeTab === tab.key ? "bg-amber-500 text-zinc-950" : "bg-zinc-800 text-zinc-300"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-1">
            {visibleActions.map((item) => {
              const selected = item.key === activeAction;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    onSelectAction(item.key);
                    onSelectFrameIndex(0);
                  }}
                  className={`flex items-center justify-between rounded px-2 py-1.5 text-left text-xs ${
                    selected ? "bg-zinc-800 text-amber-200" : "text-zinc-300 hover:bg-zinc-900"
                  }`}
                >
                  <span>
                    {showFrmCodes ? <span className="mr-2 font-mono text-zinc-500">{item.code}</span> : null}
                    {item.label}
                  </span>
                  <span className={`h-2 w-2 rounded-full ${statusColor(item.key)}`} />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => onGenerateAction(activeAction)}
            className="mt-auto rounded bg-amber-500 px-3 py-2 text-xs font-semibold text-zinc-950 disabled:opacity-40"
          >
            {isGenerating ? "Drawing..." : "Generate action"}
          </button>
          <button
            type="button"
            disabled={isGenerating || currentFrames.length === 0}
            onClick={() => void handleMirrorToOppositeFacing()}
            className="rounded border border-zinc-700 px-3 py-2 text-xs text-zinc-200 disabled:opacity-40"
          >
            Mirror Opposite Facing ({activeDirection}↔{oppositeDir})
          </button>
          {onBatchGenerateMissing ? (
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => onBatchGenerateMissing(visibleActions.map((item) => item.key), { mirrorMode: true })}
              className="rounded border border-zinc-700 px-3 py-2 text-xs text-zinc-200 disabled:opacity-40"
            >
              Fill missing in this tab
            </button>
          ) : null}
        </aside>
      </div>

      {settingsOpen && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" onClick={() => setSettingsOpen(false)}>
          <div className="w-full max-w-md max-h-[80vh] overflow-y-auto rounded-lg border border-zinc-700 bg-zinc-900 p-4 text-sm" onClick={(event) => event.stopPropagation()}>
            <p className="mb-2 font-medium">Settings</p>
            <p className="mb-3 text-xs leading-5 text-zinc-400">
              Drawing uses your own xAI key, kept only on this device. Get a key at console.x.ai, paste it here, then Save.
              Uploading frames, playback, and export still work without a key.
            </p>
            <label className="mb-1 block text-xs text-zinc-400">xAI API key</label>
            <input
              type="password"
              value={keyDraft}
              onChange={(event) => setKeyDraft(event.target.value)}
              placeholder={keySaved ? "Key saved — paste a new one to replace it" : "Paste your key"}
              autoComplete="off"
              className="mb-3 w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-2 text-xs text-zinc-100"
            />
            <p className="mb-3 text-xs text-zinc-500">{keyNote}</p>
            <div className="flex justify-end gap-2">
              {keySaved ? (
                <button
                  type="button"
                  onClick={() => {
                    setApiKey("");
                    setKeyDraft("");
                    setKeySaved(false);
                    setKeyNote("Key removed from this device.");
                  }}
                  className="mr-auto rounded border border-zinc-700 px-3 py-1.5 text-xs"
                >
                  Remove key
                </button>
              ) : null}
              <button type="button" onClick={() => setSettingsOpen(false)} className="rounded border border-zinc-700 px-3 py-1.5 text-xs">
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!keyDraft.trim()) {
                    setKeyNote("Paste a key first, or close if you already saved one.");
                    return;
                  }
                  setApiKey(keyDraft);
                  setKeyDraft("");
                  setKeySaved(true);
                  setKeyNote(`Saved key ${maskApiKey(getApiKey())}. It stays on this device only.`);
                }}
                className="rounded bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950"
              >
                Save
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
      {exportOpen && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" onClick={() => setExportOpen(false)}>
          <div className="w-full max-w-sm max-h-[80vh] overflow-y-auto rounded-lg border border-zinc-700 bg-zinc-900 p-4 text-sm" onClick={(event) => event.stopPropagation()}>
            <p className="mb-3 font-medium">Export FRM zip</p>
            <label className="mb-2 flex items-center gap-2 text-xs text-zinc-300">
              <input type="checkbox" checked={hdScale} onChange={(event) => setHdScale(event.target.checked)} />
              2× HD cells ({FALLOUT2_HD_STANDARD.cellWidth}×{FALLOUT2_HD_STANDARD.cellHeight})
            </label>
            <label className="mb-2 flex items-center gap-2 text-xs text-zinc-300">
              <input type="checkbox" checked={onlyCompleted} onChange={(event) => setOnlyCompleted(event.target.checked)} />
              Only facings that already have a frame
            </label>
            <label className="mb-4 flex items-center gap-2 text-xs text-zinc-300">
              Playback FPS
              <input
                type="number"
                min={1}
                max={30}
                value={fps}
                onChange={(event) => setFps(Math.max(1, Math.min(30, Number(event.target.value) || 10)))}
                className="w-14 rounded border border-zinc-700 bg-zinc-950 px-1 py-1 text-xs"
              />
              <span className="text-zinc-500">(used when a file has no stored FRM fps)</span>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setExportOpen(false)} className="rounded border border-zinc-700 px-3 py-1.5 text-xs">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportZip({ hdScale, onlyCompleted, fps });
                  setExportOpen(false);
                }}
                className="rounded bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950"
              >
                Download
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
