import { loadReferenceTiming, MAINE_GAME_CODES, UNARMED_REVIEW_CODES } from "@/lib/fo2-render/review-timing";
// Simple screen: pick a rigged 3D model -> see it turn -> Make FRMs -> zip. Everything renders on this device (three.js), no server.
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { IsoRenderer, loadModel, loadSetup, makeFrm, RenderBoundaryError, resetQuantizer, DEFAULT_LOOK, type Look, type Model, type Setup } from "@/lib/fo2-render/renderer";
import { combinedView, exportZip, makeSetFile, mergeSets, splitToFrx, type SetFile } from "@/lib/frm-set";
import { codeInfo } from "@/lib/fo2-codes";
import { saveBlob } from "@/lib/save-file";
import { importColorPalBytes, loadColorPal } from "@/lib/palette";
import { FrmPlayer } from "@/components/frm-player";
import { SimpleHome } from "@/components/simple-home";

const BUNDLED = [
  { id: "MF3DCV", label: "Male civilian" }, { id: "MFCIVF", label: "Female civilian" },
  { id: "MFBASM", label: "Base male (plain)" }, { id: "MFBASF", label: "Base female (plain)" },
  { id: "MFBSHM", label: "Heavyset male (plain)" }, { id: "MFBSHF", label: "Heavyset female (plain)" },
  { id: "MFBSEM", label: "Elder male (plain)" }, { id: "MFBSEF", label: "Elder female (plain)" },
  { id: "MFBSKD", label: "Child (plain)" }, { id: "MFBSAR", label: "Armored frame (plain)" },
];

/** turning preview of the model with its walk playing, same iso camera + lights */
function useSpinPreview(canvas: React.RefObject<HTMLCanvasElement | null>, model: Model | null, setup: Setup | null, exporting: React.RefObject<boolean>) {
  useEffect(() => {
    const cv = canvas.current; if (!cv || !model || !setup) return;
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    r.outputColorSpace = THREE.SRGBColorSpace; r.shadowMap.enabled = true;
    const iso = new IsoRenderer(setup, DEFAULT_LOOK, document.createElement("canvas")); // reuse its lights/camera setup
    const scene = iso.scene; const cam = iso.cam.clone();
    const obj = cloneSkinned(model.gltf.scene) as THREE.Object3D; iso.root.add(obj);
    const mixer = new THREE.AnimationMixer(obj);
    const clip = model.gltf.animations.find((a) => a.name === "AB_E") ?? model.gltf.animations.find((a) => a.name === "AB") ?? model.gltf.animations[0];
    if (clip) mixer.clipAction(clip).play();
    let raf = 0, last = performance.now(), yaw = 0, stopped = false;
    const resize = () => {
      const w = cv.clientWidth || 300, h = cv.clientHeight || 300; r.setPixelRatio(Math.min(2, devicePixelRatio)); r.setSize(w, h, false);
      const oh = setup.ortho_height * 1.05, ow = oh * w / h; cam.left = -ow / 2; cam.right = ow / 2; cam.top = oh / 2; cam.bottom = -oh / 2; cam.updateProjectionMatrix();
    };
    resize(); const ro = new ResizeObserver(resize); ro.observe(cv);
    const tick = (t: number) => {
      if (stopped) return; const dt = (t - last) / 1000; last = t;
      if (!exporting.current) {
        mixer.update(dt * 0.6); yaw += dt * 0.6; iso.root.rotation.y = yaw; r.render(scene, cam);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { stopped = true; cancelAnimationFrame(raf); ro.disconnect(); r.dispose(); iso.renderer.dispose(); };
  }, [canvas, model, setup, exporting]);
}

export function ModelHome() {
  const [mode, setMode] = useState<"models" | "picture">("models");
  const [more, setMore] = useState(false);
  const [msg, setMsg] = useState("Pick a model, then tap Make FRMs. Everything is made on this device.");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [model, setModel] = useState<Model | null>(null);
  const [picked, setPicked] = useState("");
  const [name, setName] = useState("MF3DCV");
  const [codes, setCodes] = useState<string[]>([]);
  const [files, setFiles] = useState<SetFile[]>([]);
  const [sel, setSel] = useState("");
  const [busy, setBusy] = useState(false);
  const [look, setLook] = useState<Look>({ ...DEFAULT_LOOK });
  const [palReady, setPalReady] = useState(false);
  const [times, setTimes] = useState<string>("");
  const [exportReport, setExportReport] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null); const glbInput = useRef<HTMLInputElement>(null); const palInput = useRef<HTMLInputElement>(null);
  const iso = useRef<IsoRenderer | null>(null);
  const exporting = useRef(false);
  useEffect(() => {
    void loadColorPal().then(() => setPalReady(true)).catch(() => setPalReady(false));
    void loadSetup().then((s) => setSetup(s.setup)).catch((e) => setMsg("Render setup missing: " + e));
  }, []);
  useSpinPreview(canvas, model, setup, exporting);

  async function pick(id: string, bytes?: ArrayBuffer, label?: string) {
    try {
      setPicked(id); setMsg(`Loading ${label ?? id}…`);
      const buf = bytes ?? await (await fetch(`./models/${id}.glb`)).arrayBuffer();
      const m = await loadModel(buf, label ?? id);
      setModel(m); setCodes(id === "MF3DCV" ? UNARMED_REVIEW_CODES.filter((code) => m.codes.includes(code)) : m.codes); setName((m.meta.name || id).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6).padEnd(6, "X"));
      setMsg(`${label ?? id}: ${m.codes.length} action${m.codes.length === 1 ? "" : "s"} (${m.codes.join(", ") || "none"}). Tap Make FRMs.`);
    } catch (e) { setMsg("Could not load that model: " + (e as Error).message); }
  }
  useEffect(() => { void pick("MF3DCV", undefined, "Male civilian"); }, []);

  async function makeAll(full = false) {
    if (!model || !setup || exporting.current) return;
    if (!palReady) { setMsg("Import your color.pal first (More → Import color.pal). Use the file from your own Fallout 2 copy."); return; }
    exporting.current = true;
    setBusy(true);
    try {
      const review = picked === "MF3DCV" && !full;
      const checked = review || full;
      const actions = full ? MAINE_GAME_CODES : codes;
      const required = full ? MAINE_GAME_CODES : UNARMED_REVIEW_CODES;
      const missing = checked ? required.filter((code) => !model.codes.includes(code)) : [];
      if (missing.length) throw new Error(`Missing model actions: ${missing.join(", ")}`);
      const timing = checked ? await loadReferenceTiming(actions) : (await loadSetup()).timing;
      if (!iso.current) iso.current = new IsoRenderer(setup, look);
      const r = iso.current;
      r.look = look;
      r.applyLook();
      r.setModel(model);
      const made: SetFile[] = [];
      const failures: string[] = [];
      const tl: string[] = [];
      for (const code of actions) {
        const render = () => makeFrm(r, timing, code, name, (step) => setMsg(`Making ${step}`), checked);
        try {
          const width = Math.max(setup.res[0], 96 * setup.ss);
          const height = Math.max(setup.res[1], 144 * setup.ss);
          r.setExportViewport(setup, width, height);
          let result;
          try {
            result = await render();
          } catch (error) {
            if (!(error instanceof RenderBoundaryError)) throw error;
            r.setExportViewport(setup, width * 2, height * 2);
            result = await render();
          }
          const file = makeSetFile(result.name, result.bytes);
          if (!file) throw new Error(`${code}: the encoded FRM could not be read`);
          if (checked && file.problems.length) throw new Error(`${code}: ${file.problems.join(", ")}`);
          made.push(file);
          tl.push(`${code} ${(result.ms / 1000).toFixed(1)} s`);
        } catch (error) {
          failures.push((error as Error).message);
        }
      }
      const summary = `${made.length}/${actions.length} actions exported`;
      setExportReport([summary, ...failures].join("\n"));
      setFiles(checked ? made : mergeSets(files, made));
      setSel(made.find((file) => file.code === "AB") ? `${name}AB` : made[0] ? `${name}${made[0].code}` : "");
      setTimes(tl.join(", "));
      setMsg(failures.length ? `Incomplete: ${summary}. See More for failed actions.` : `Done: ${summary}. Tap Download zip.`);
    } catch (e) { setMsg("Failed: " + (e as Error).message); }
    finally {
      exporting.current = false;
      setBusy(false);
    }
  }
  const groups = useMemo(() => { const m = new Map<string, SetFile[]>(); for (const f of files) { const k = f.prefix + f.code; m.set(k, [...(m.get(k) ?? []), f]); } return [...m.entries()].sort(); }, [files]);
  useEffect(() => { if (!sel && groups.length) setSel(groups.find(([k]) => k.endsWith("AB"))?.[0] ?? groups[0]![0]); }, [groups, sel]);
  const view = useMemo(() => { const g = groups.find(([k]) => k === sel); return g ? combinedView(files, g[1][0]!.prefix, g[1][0]!.code) : null; }, [sel, files, groups]);
  async function download() {
    const zip = exportZip(files, { "README.txt": `Made on-device by Critter Press from a rigged 3D model (${model?.label ?? ""}).\nCopy the .FRM files to <game>/data/art/critters/ and add a critters.lst line. Not tested in the game engine by the app.\n${exportReport}\n` });
    await saveBlob(new Blob([zip as BlobPart], { type: "application/zip" }), `${files[0]?.prefix ?? name}_FRM_set.zip`);
  }
  function fullscreen() { const d = document.documentElement as any; if (!document.fullscreenElement) void d.requestFullscreen?.().catch(() => {}); else void document.exitFullscreen(); }
  const lk = (k: keyof Look, v: number) => setLook((o) => ({ ...o, [k]: v }));

  if (mode === "picture") return (<div><button className="sh-btn sh-small" style={{ position: "fixed", left: 8, bottom: 8, zIndex: 60 }} onClick={() => setMode("models")}>← 3D models</button><SimpleHome /></div>);

  return (
    <div className="sh-root">
      <header className="sh-top">
        <span className="sh-title">CRITTER PRESS</span>
        <span className="sh-msg" role="status">{msg}</span>
        <button className="sh-btn sh-small" onClick={fullscreen} title="Fullscreen">⛶</button>
        <button className={"sh-btn sh-small" + (more ? " on" : "")} onClick={() => setMore(!more)}>More</button>
      </header>
      <main className="sh-main">
        <section className="sh-drop mh-pick">
          <div className="sh-label">1. Pick a model</div>
          <div className="mh-grid">
            {BUNDLED.map((b) => <button key={b.id} className={"mh-tile" + (picked === b.id ? " on" : "")} disabled={busy} onClick={() => void pick(b.id, undefined, b.label)}><b>{b.label}</b><small>{b.id}</small></button>)}
            <button className={"mh-tile" + (picked === "file" ? " on" : "")} disabled={busy} onClick={() => glbInput.current?.click()}><b>Load .glb</b><small>your own model</small></button>
          </div>
          <input ref={glbInput} type="file" accept=".glb,model/gltf-binary" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) await pick("file", await f.arrayBuffer(), f.name.replace(/\.glb$/i, "")); }} />
        </section>
        <section className="sh-model">
          <div className="sh-label">2. Your model</div>
          <canvas ref={canvas} className="mh-canvas" aria-label="3D model preview" />
        </section>
        <section className="sh-out">
          <button className="sh-btn sh-big" disabled={!model || busy || !codes.length || !palReady} onClick={() => void makeAll()}>{busy ? "Making FRMs…" : picked === "MF3DCV" ? "3. Render unarmed review set" : "3. Render selected actions"}</button>
          <button className="sh-btn sh-big" disabled={!model || !setup || busy || !palReady} onClick={() => void makeAll(true)}>Render full game set ({MAINE_GAME_CODES.length} actions)</button>
          <div className="sh-player">{palReady && view ? <FrmPlayer frm={view} /> : <div className="sh-empty">FRM preview</div>}</div>
          {groups.length > 0 && <div className="sh-chips">{groups.map(([k, g]) => (
            <button key={k} className={"sh-chip" + (k === sel ? " on" : "") + (g.some((f) => f.problems.length) ? " bad" : "")} title={codeInfo(g[0]!.code)?.name ?? "?"} onClick={() => setSel(k)}>{k}</button>))}</div>}
          <button className="sh-btn sh-big sh-dl" disabled={!files.length || busy} onClick={() => void download()}>Download zip ({files.length})</button>
        </section>
      </main>
      {more && (
        <div className="sh-more">
          <label>Critter name (6 chars) <input value={name} maxLength={6} onChange={(e) => setName(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))} /></label>
          <div>Actions to make: {model?.codes.filter((c) => picked !== "MF3DCV" || UNARMED_REVIEW_CODES.some((code) => code === c)).map((c) => (
            <label key={c} style={{ marginRight: 10 }}><input type="checkbox" style={{ width: "auto" }} disabled={busy} checked={codes.includes(c)} onChange={(e) => setCodes((o) => e.target.checked ? [...o, c].sort() : o.filter((x) => x !== c))} /> {c} {codeInfo(c)?.name ?? ""}</label>))}</div>
          <div className="sh-row">
            {(["key", "fill", "ambient", "exposure"] as const).map((k) => (
              <label key={k}>{k} <input type="range" min={0.5} max={1.5} step={0.05} value={look[k]} style={{ width: 110 }} onChange={(e) => lk(k, +e.target.value)} /> {look[k].toFixed(2)}</label>))}
            <button className="sh-btn sh-small" onClick={() => setLook({ ...DEFAULT_LOOK })}>Reset light (matches Blender)</button>
          </div>
          <div className="sh-row">
            <button className="sh-btn sh-small" disabled={!files.length} onClick={() => setFiles((fs) => mergeSets(fs, fs.flatMap(splitToFrx)))}>Also write .FR0–.FR5</button>
            <button className="sh-btn sh-small" disabled={!files.length} onClick={() => { setFiles([]); setSel(""); }}>Clear set</button>
            <button className="sh-btn sh-small" onClick={() => setMode("picture")}>Picture → 3D (needs my computer)</button>
          </div>
          <div className="sh-row">
            <button className="sh-btn sh-small" onClick={() => palInput.current?.click()}>{palReady ? "Replace color.pal" : "Import color.pal"}</button>
            <span className="sh-note">{palReady ? "Palette is saved on this device only." : "Needed to make FRMs. Use color.pal from your own Fallout 2 copy (GOG, etc.). It is not bundled."}</span>
            <input ref={palInput} type="file" accept=".pal,.PAL" hidden onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = "";
              if (!f) return;
              try {
                importColorPalBytes(new Uint8Array(await f.arrayBuffer()));
                resetQuantizer();
                setPalReady(true);
                setMsg("color.pal imported and remembered on this device.");
              } catch (err) { setMsg("Could not import color.pal: " + (err as Error).message); }
            }} />
          </div>
          {exportReport && <pre className="sh-note">{exportReport}</pre>}
          {times && <div className="sh-note">Last render times on this device: {times}</div>}
          <div className="sh-files">{files.map((f) => <div key={f.name} className={f.problems.length ? "bad" : ""}>{f.name} — {codeInfo(f.code)?.name ?? "?"} — {f.frm ? `${f.frm.framesPerDirection} fr, ${f.frm.fps} fps, ${f.bytes.byteLength} bytes` : f.error}{f.problems.length ? ` — ${f.problems.join("; ")}` : ""}</div>)}</div>
          <p className="sh-note">Where things run: picking a model, rendering the 6 facings, colour reduction to your imported color.pal and FRM writing all run on this device. Only "Picture → 3D" needs the computer with Blender. color.pal is never shipped with the app; you import it once and it stays on this device.</p>
        </div>
      )}
    </div>
  );
}
