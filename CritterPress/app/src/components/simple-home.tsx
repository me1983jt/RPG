import { useEffect, useMemo, useRef, useState } from "react";
import { ALL_CODES, codeInfo } from "@/lib/fo2-codes";
import { combinedView, exportZip, importToSet, joinFrx, mergeSets, splitToFrx, type SetFile } from "@/lib/frm-set";
import { getMakerUrl, setMakerUrl, startModel, getJob, startFrms, getZip, health, type MakerJob } from "@/lib/maker";
import { saveBlob } from "@/lib/save-file";
import { loadColorPal } from "@/lib/palette";
import { FrmPlayer } from "@/components/frm-player";
import { CritterPress } from "@/components/critter-press";

type Stage = "empty" | "picture" | "modelling" | "model" | "making" | "done";

export function SimpleHome() {
  const [more, setMore] = useState(false);
  const [studio, setStudio] = useState(false);
  const [stage, setStage] = useState<Stage>("empty");
  const [picture, setPicture] = useState<string>("");
  const [pictureBytes, setPictureBytes] = useState<Uint8Array | null>(null);
  const [job, setJob] = useState<MakerJob | null>(null);
  const [msg, setMsg] = useState("Drop a picture of your character — or a zip / FRM files you already have.");
  const [files, setFiles] = useState<SetFile[]>([]);
  const [name, setName] = useState("MF3DCV");
  const [maker, setMaker] = useState(getMakerUrl());
  const [makerOk, setMakerOk] = useState<string>("");
  const [sel, setSel] = useState<string>("");
  const [drag, setDrag] = useState(false);
  const [palReady, setPalReady] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { void loadColorPal().then(() => setPalReady(true)).catch(() => setMsg("Import color.pal first: go back to 3D models, open More, and Import color.pal from your own Fallout 2 copy.")); }, []);
  // When this page is served by the 3D maker itself, use it automatically (no settings needed).
  useEffect(() => {
    if (getMakerUrl() || !/^https?:$/.test(location.protocol) || location.hostname === "localhost" && location.port === "") return;
    void fetch("./api/health").then((r) => r.ok ? r.json() : null).then((h) => { if (h?.ok) { setMakerUrl(location.origin); setMaker(location.origin); setMakerOk(`Connected. It can make: ${h.actions.join(", ")}`); } }).catch(() => {});
  }, []);

  const groups = useMemo(() => {
    const m = new Map<string, SetFile[]>();
    for (const f of files) { const k = f.prefix + f.code; m.set(k, [...(m.get(k) ?? []), f]); }
    return [...m.entries()].sort();
  }, [files]);
  useEffect(() => { if (!sel && groups.length) setSel(groups.find(([k]) => k.endsWith("AB"))?.[0] ?? groups[0]![0]); }, [groups, sel]);
  const view = useMemo(() => { if (!sel) return null; const g = groups.find(([k]) => k === sel); if (!g) return null; return combinedView(files, g[1][0]!.prefix, g[1][0]!.code); }, [sel, files, groups]);

  async function onFiles(list: FileList | File[]) {
    const arr = [...list]; if (!arr.length) return;
    const pics = arr.filter((f) => f.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(f.name));
    const rest = arr.filter((f) => !pics.includes(f));
    if (rest.length) {
      const inputs = await Promise.all(rest.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
      const r = await importToSet(inputs);
      setFiles((old) => mergeSets(old, r.files));
      const bad = r.files.filter((f) => f.problems.length).length;
      setMsg(`Loaded ${r.files.length} FRM file${r.files.length === 1 ? "" : "s"}${bad ? `, ${bad} with problems (see More)` : ""}${r.ignored.length ? `, ignored ${r.ignored.length} other files` : ""}.`);
      if (r.files.length) setStage("done");
    }
    if (pics.length) {
      const f = pics[0]!; const bytes = new Uint8Array(await f.arrayBuffer());
      setPictureBytes(bytes); setPicture(URL.createObjectURL(f)); setStage("picture"); setJob(null);
      if (!getMakerUrl()) { setMsg("Picture loaded. The 3D build runs on your computer, not the phone: open More and enter your 3D maker address."); return; }
      void makeModel(bytes);
    }
  }

  async function poll(id: string, until: (j: MakerJob) => boolean) {
    for (;;) {
      const j = await getJob(id); setJob(j); setMsg(j.message);
      if (j.stage === "error") throw new Error(j.message);
      if (until(j)) return j;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  async function makeModel(bytes = pictureBytes) {
    if (!bytes) return;
    try {
      setStage("modelling"); setMsg("Building the 3D model from your picture…");
      const j = await startModel(bytes, name); setJob(j);
      await poll(j.id, (x) => x.stage === "model-ready");
      setStage("model");
    } catch (e) { setStage("picture"); setMsg((e as Error).message); }
  }
  async function makeAll() {
    if (!job) return;
    try {
      setStage("making"); const j = await startFrms(job.id, name); setJob(j);
      await poll(j.id, (x) => x.stage === "done");
      const zip = await getZip(j.id);
      const r = await importToSet([{ name: `${name}_set.zip`, bytes: zip }]);
      setFiles((old) => mergeSets(old, r.files)); setSel(""); setStage("done");
      setMsg(`Done: ${r.files.length} FRM files. Tap Download zip.`);
    } catch (e) { setStage("model"); setMsg((e as Error).message); }
  }
  async function download() {
    const missing = ALL_CODES.filter((c) => !files.some((f) => f.code === c.code)).map((c) => c.code);
    const zip = exportZip(files, { "MISSING_CODES.txt": `Codes not in this set (${missing.length}):\n${missing.join(" ")}\n` });
    await saveBlob(new Blob([zip as BlobPart], { type: "application/zip" }), `${files[0]?.prefix ?? name}_FRM_set.zip`);
  }
  async function checkMaker() {
    setMakerUrl(maker);
    try { const h = await health(); setMakerOk(`Connected. It can make: ${h.actions.join(", ")}`); } catch (e) { setMakerOk("Not reachable: " + (e as Error).message); }
  }
  function fullscreen() { const d = document.documentElement as any; if (!document.fullscreenElement) void d.requestFullscreen?.().catch(() => {}); else void document.exitFullscreen(); }

  if (studio) return (<div><button className="sh-btn sh-small" style={{ position: "fixed", right: 8, bottom: 8, zIndex: 50 }} onClick={() => setStudio(false)}>← Simple screen</button><CritterPress /></div>);

  const busy = stage === "modelling" || stage === "making";
  return (
    <div className="sh-root" onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); void onFiles(e.dataTransfer.files); }}>
      <header className="sh-top">
        <span className="sh-title">CRITTER PRESS</span>
        <span className="sh-msg" role="status">{msg}</span>
        <button className="sh-btn sh-small" onClick={fullscreen} title="Fullscreen">⛶</button>
        <button className={"sh-btn sh-small" + (more ? " on" : "")} onClick={() => setMore(!more)}>More</button>
      </header>
      <main className="sh-main">
        <section className={"sh-drop" + (drag ? " drag" : "")} onClick={() => inputRef.current?.click()} role="button" aria-label="Drop a picture">
          <input ref={inputRef} type="file" multiple accept="image/*,.zip,.frm,.fr0,.fr1,.fr2,.fr3,.fr4,.fr5" hidden onChange={(e) => e.target.files && void onFiles(e.target.files)} />
          {picture ? <img src={picture} alt="your picture" /> : <div className="sh-drop-text"><b>Drop a picture</b><br />or tap to choose<br /><small>(zip / FRM files work too)</small></div>}
        </section>
        <section className="sh-model">
          <div className="sh-label">3D model</div>
          {job?.preview_b64 ? <img src={`data:image/png;base64,${job.preview_b64}`} alt="3D model preview" /> :
            <div className="sh-empty">{stage === "modelling" ? `Building… ${Math.round((job?.progress ?? 0) * 100)}%` : "appears here"}</div>}
        </section>
        <section className="sh-out">
          <button className="sh-btn sh-big" disabled={stage !== "model" || busy} onClick={() => void makeAll()}>
            {stage === "making" ? `Making FRMs… ${Math.round((job?.progress ?? 0) * 100)}%` : "Make all FRMs"}
          </button>
          <div className="sh-player">{palReady && view ? <FrmPlayer frm={view} /> : <div className="sh-empty">FRM preview</div>}</div>
          {groups.length > 0 && <div className="sh-chips">{groups.map(([k, g]) => (
            <button key={k} className={"sh-chip" + (k === sel ? " on" : "") + (g.some((f) => f.problems.length) ? " bad" : "")} title={codeInfo(g[0]!.code)?.name ?? "unknown code"} onClick={() => setSel(k)}>{k}{g.length > 1 ? `×${g.length}` : ""}</button>))}</div>}
          <button className="sh-btn sh-big sh-dl" disabled={!files.length} onClick={() => void download()}>Download zip ({files.length})</button>
        </section>
      </main>
      {more && (
        <div className="sh-more">
          <label>3D maker address <input value={maker} placeholder="http://192.168.1.20:8765" onChange={(e) => setMaker(e.target.value)} /></label>
          <button className="sh-btn sh-small" onClick={() => void checkMaker()}>Connect</button> <span>{makerOk}</span>
          <label>Critter name (6 chars) <input value={name} maxLength={6} onChange={(e) => setName(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))} /></label>
          <div className="sh-row">
            <button className="sh-btn sh-small" disabled={!files.length} onClick={() => setFiles((fs) => mergeSets(fs, fs.flatMap(splitToFrx)))}>Also write .FR0–.FR5</button>
            <button className="sh-btn sh-small" disabled={!files.length} onClick={() => setFiles((fs) => { const keys = [...new Set(fs.filter((f) => f.ext !== "FRM").map((f) => f.prefix + "|" + f.code))]; return mergeSets(fs, keys.map((k) => joinFrx(fs, k.split("|")[0]!, k.split("|")[1]!)).filter(Boolean) as SetFile[]); })}>Join .FR0–.FR5 into .FRM</button>
            <button className="sh-btn sh-small" disabled={!files.length} onClick={() => { setFiles([]); setSel(""); }}>Clear set</button>
            <button className="sh-btn sh-small" onClick={() => setStudio(true)}>Open full studio (old screen)</button>
          </div>
          <div className="sh-files">{files.map((f) => <div key={f.name} className={f.problems.length ? "bad" : ""}>{f.name} — {codeInfo(f.code)?.name ?? "?"} — {f.frm ? `${f.frm.framesPerDirection} fr, ${f.frm.fps} fps` : f.error}{f.problems.length ? ` — ${f.problems.join("; ")}` : ""}</div>)}</div>
          <p className="sh-note">Where things run: this app shows, checks, imports and exports FRMs on the phone. Building the 3D model and rendering the frames runs on a computer with the 3D maker (civ3d_server.py, Blender). The app only sends it your picture and gets back a zip.</p>
        </div>
      )}
    </div>
  );
}
