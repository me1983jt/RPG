// On-device Fallout 2 critter renderer: rigged GLB -> three.js (same orthographic iso camera + lights as the Blender pipeline)
// -> 6 facings at 8x -> post.ts (downscale, color.pal, FRM). No server.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { buildDirs, cleanSpecks, encodeFrm, framePx, loadPal, Quantizer, type HiRes } from "./post";

export type Setup = {
  ppm: number; ss: number; res: [number, number]; ortho_height: number; cam_pos: number[]; cam_forward: number[]; cam_up: number[];
  anchor_px: [number, number]; dir_names: string[]; dir_yaw_deg: number[];
  key: { dir: number[]; energy: number }; fill: { dir: number[]; energy: number }; world: { color: number[]; strength: number };
  shadow_sun: { dir: number[] };
};
export type Timing = { codes: Record<string, { fps: number; frames: number; action_frame: number; offsets: [number, number][][] }> };
export type ClipInfo = { frames: number; fps: number; offsets: "vanilla" | "zero"; per_direction?: boolean; action_frame?: number };
export type Fo2Meta = { name: string; key_fps: number; clips: Record<string, ClipInfo>; dir_suffix: string[] };
export type Model = { gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] }; meta: Fo2Meta; codes: string[]; label: string };

/** Lighting knobs (defaults = Blender values; ambientScale/shadow tuned to match Cycles GI, see README) */
export type Look = { key: number; fill: number; ambient: number; aoDarken: number; shadowRadius: number; exposure: number };
export const DEFAULT_LOOK: Look = { key: 1, fill: 1, ambient: 1, aoDarken: 0, shadowRadius: 2, exposure: 1 };

let _setup: Setup | null = null, _timing: Timing | null = null;
export async function loadSetup(base = "./models/") {
  if (!_setup) _setup = await (await fetch(base + "fo2_render_setup.json")).json();
  // Optional: a user may later add fo2_timing.json. We do not ship vanilla-derived offset tables.
  if (!_timing) {
    try {
      const res = await fetch(base + "fo2_timing.json");
      _timing = res.ok ? await res.json() : { codes: {} };
    } catch {
      _timing = { codes: {} };
    }
  }
  return { setup: _setup!, timing: _timing! };
}

export async function loadModel(src: ArrayBuffer, label: string): Promise<Model> {
  const gltf = await new GLTFLoader().parseAsync(src, "");
  let meta: Fo2Meta | null = null;
  const raw = (gltf.scene.userData as any)?.fo2 ?? (gltf as any).userData?.fo2;
  if (raw) meta = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!meta) meta = { name: label.slice(0, 6).toUpperCase(), key_fps: 10, clips: {}, dir_suffix: ["NE", "E", "SE", "SW", "W", "NW"] };
  const codes = [...new Set(gltf.animations.map((a) => a.name.split("_")[0]!).filter((c) => /^[A-Z]{2}$/.test(c)))].sort();
  gltf.scene.traverse((o: any) => {
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      const m = o.material as THREE.MeshStandardMaterial; m.envMapIntensity = 0; m.metalness = 0;
      if (m.alphaTest) m.alphaToCoverage = false;
    }
  });
  return { gltf, meta, codes, label };
}

function v3(a: number[]) { return new THREE.Vector3(a[0], a[1], a[2]); }

export class IsoRenderer {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); cam: THREE.OrthographicCamera; root = new THREE.Group();
  key: THREE.DirectionalLight; fill: THREE.DirectionalLight; amb: THREE.AmbientLight; sun: THREE.DirectionalLight; ground: THREE.Mesh;
  rt: THREE.WebGLRenderTarget; floatRT = true; model: Model | null = null; mixer: THREE.AnimationMixer | null = null;
  constructor(public setup: Setup, public look: Look = DEFAULT_LOOK, canvas?: HTMLCanvasElement) {
    const [W, H] = setup.res;
    this.renderer = new THREE.WebGLRenderer({ canvas: canvas ?? document.createElement("canvas"), antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.setClearColor(0x000000, 0);
    const oh = setup.ortho_height, ow = oh * W / H;
    this.cam = new THREE.OrthographicCamera(-ow / 2, ow / 2, oh / 2, -oh / 2, 0.1, 60);
    this.cam.position.copy(v3(setup.cam_pos)); this.cam.up.copy(v3(setup.cam_up));
    this.cam.lookAt(v3(setup.cam_pos).add(v3(setup.cam_forward))); this.cam.updateMatrixWorld(true);
    const mk = (dir: number[], I: number, shadow: boolean) => {
      const l = new THREE.DirectionalLight(0xffffff, I); l.position.copy(v3(dir).multiplyScalar(-8)).add(new THREE.Vector3(0, 0.9, 0));
      l.target.position.set(0, 0.9, 0); this.scene.add(l, l.target);
      if (shadow) { l.castShadow = true; const c = l.shadow.camera as THREE.OrthographicCamera; c.left = -1.6; c.right = 1.6; c.top = 1.6; c.bottom = -1.6; c.near = 1; c.far = 20; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.012; }
      return l;
    };
    this.key = mk(setup.key.dir, setup.key.energy, true); this.fill = mk(setup.fill.dir, setup.fill.energy, false);
    const wc = setup.world.color.map((c) => c * setup.world.strength * Math.PI); // uniform world radiance L -> three ambient irradiance pi*L
    this.amb = new THREE.AmbientLight(new THREE.Color(wc[0], wc[1], wc[2]), 1); this.scene.add(this.amb);
    this.sun = mk(setup.shadow_sun.dir, 4, true); this.sun.visible = false;
    this.sun.shadow.bias = -0.0002; this.sun.shadow.radius = 1.5;
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ color: 0x000000, opacity: 1 }));
    this.ground.rotation.x = -Math.PI / 2; this.ground.receiveShadow = true; this.ground.visible = false; this.scene.add(this.ground);
    this.scene.add(this.root);
    // Float target (exact, linear) when the GPU can render+read floats; otherwise 8-bit sRGB target (older phones).
    const forceByte = typeof location !== "undefined" && /[?&]byte=1/.test(location.search);
    this.floatRT = !forceByte && this.renderer.extensions.has("EXT_color_buffer_float");
    this.rt = new THREE.WebGLRenderTarget(W, H, this.floatRT
      ? { type: THREE.FloatType, samples: 4, colorSpace: THREE.NoColorSpace, depthBuffer: true }
      : { type: THREE.UnsignedByteType, samples: 4, colorSpace: THREE.SRGBColorSpace, depthBuffer: true });
    this.applyLook();
  }
  setExportViewport(base: Setup, width: number, height: number) {
    const [oldWidth, oldHeight] = base.res;
    const scale = base.ortho_height / oldHeight;
    this.setup = {
      ...base,
      res: [width, height],
      ortho_height: scale * height,
      anchor_px: [base.anchor_px[0] + (width - oldWidth) / 2, base.anchor_px[1] + (height - oldHeight) / 2],
    };
    this.cam.left = -width * scale / 2;
    this.cam.right = width * scale / 2;
    this.cam.top = height * scale / 2;
    this.cam.bottom = -height * scale / 2;
    this.cam.updateProjectionMatrix();
    this.rt.setSize(width, height);
  }
  applyLook() {
    const L = this.look, s = this.setup;
    this.key.intensity = s.key.energy * L.key * L.exposure; this.fill.intensity = s.fill.energy * L.fill * L.exposure;
    this.amb.intensity = L.ambient * L.exposure; this.key.shadow.radius = L.shadowRadius;
  }
  setModel(m: Model) {
    this.root.clear(); this.model = m; this.root.add(m.gltf.scene);
    this.mixer = new THREE.AnimationMixer(m.gltf.scene);
  }
  clipFor(code: string, d: number): THREE.AnimationClip | null {
    const a = this.model!.gltf.animations; const dn = this.setup.dir_names[d];
    return a.find((c) => c.name === `${code}_${dn}`) ?? a.find((c) => c.name === code) ?? null;
  }
  pose(code: string, d: number, frame: number) {
    const clip = this.clipFor(code, d); if (!clip || !this.mixer) throw new Error(`model has no clip ${code}`);
    this.mixer.stopAllAction(); const act = this.mixer.clipAction(clip); act.reset(); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play();
    this.mixer.setTime(frame / (this.model!.meta.key_fps || 10));
    this.root.rotation.set(0, THREE.MathUtils.degToRad(this.setup.dir_yaw_deg[d]!), 0);
    this.root.updateMatrixWorld(true);
  }
  private read(): Float32Array {
    const [W, H] = this.setup.res; let buf: Float32Array;
    if (this.floatRT) { buf = new Float32Array(W * H * 4); this.renderer.readRenderTargetPixels(this.rt, 0, 0, W, H, buf); }
    else { const b8 = new Uint8Array(W * H * 4); this.renderer.readRenderTargetPixels(this.rt, 0, 0, W, H, b8); buf = new Float32Array(W * H * 4); for (let i = 0; i < b8.length; i++) buf[i] = b8[i]! / 255; }
    const out = new Float32Array(W * H * 4); // flip rows (GL is bottom-up)
    for (let y = 0; y < H; y++) out.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    return out;
  }
  private setCharVisible(colour: boolean) {
    this.model!.gltf.scene.traverse((o: any) => { if (o.isMesh) { o.material.colorWrite = colour; o.material.depthWrite = colour; } });
  }
  /** one facing/frame at 8x: straight-alpha sRGB colour + shadow-catcher alpha */
  renderHiRes(code: string, d: number, frame: number, shadow = true): { c: HiRes; s: Float32Array | null } {
    const [W, H] = this.setup.res; this.pose(code, d, frame);
    this.key.visible = this.fill.visible = this.amb.visible = true; this.sun.visible = false; this.ground.visible = false; this.setCharVisible(true);
    this.renderer.setRenderTarget(this.rt); this.renderer.clear(); this.renderer.render(this.scene, this.cam);
    const lin = this.read(); const rgba = new Float32Array(W * H * 4);
    const enc = (v: number) => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; };
    for (let i = 0; i < W * H; i++) {
      const a = Math.min(1, lin[i * 4 + 3]!); if (a <= 0) continue;
      if (this.floatRT) { rgba[i * 4] = enc(lin[i * 4]! / a); rgba[i * 4 + 1] = enc(lin[i * 4 + 1]! / a); rgba[i * 4 + 2] = enc(lin[i * 4 + 2]! / a); }
      else { rgba[i * 4] = Math.min(1, lin[i * 4]! / a); rgba[i * 4 + 1] = Math.min(1, lin[i * 4 + 1]! / a); rgba[i * 4 + 2] = Math.min(1, lin[i * 4 + 2]! / a); } // already sRGB
      rgba[i * 4 + 3] = a;
    }
    let s: Float32Array | null = null;
    if (shadow) {
      this.key.visible = this.fill.visible = this.amb.visible = false; this.sun.visible = true; this.ground.visible = true; this.setCharVisible(false);
      this.renderer.clear(); this.renderer.render(this.scene, this.cam);
      const sl = this.read(); s = new Float32Array(W * H); for (let i = 0; i < W * H; i++) s[i] = sl[i * 4 + 3]!;
      this.setCharVisible(true); this.ground.visible = false; this.sun.visible = false; this.key.visible = this.fill.visible = this.amb.visible = true;
    }
    this.renderer.setRenderTarget(null);
    return { c: { w: W, h: H, rgba }, s };
  }
}

let _Q: Quantizer | null = null;
export function resetQuantizer() { _Q = null; }
export async function quantizer() { if (!_Q) _Q = new Quantizer(await loadPal()); return _Q; }

export class RenderBoundaryError extends Error {
  constructor(code: string, direction: number, frame: number) {
    super(`${code}: render boundary at facing ${direction + 1}, frame ${frame + 1}`);
  }
}

export type MadeFrm = { name: string; bytes: Uint8Array; code: string; ms: number; perFrameMs: number; specksRemoved: number; edgeWarn: boolean };

/** render one action code (6 facings) and encode the FRM, all in this browser */
export async function makeFrm(r: IsoRenderer, timing: Timing, code: string, name6: string, onStep?: (msg: string) => void, review = false): Promise<MadeFrm> {
  const t0 = performance.now(); const m = r.model!; const Q = await quantizer();
  const ci = m.meta.clips[code]; const van = timing.codes[code];
  const frames = ci?.frames ?? van?.frames ?? 1, fps = ci?.fps ?? van?.fps ?? 10;
  if (review && (!van || frames !== van.frames || fps !== van.fps)) {
    throw new Error(`${code}: model timing does not match the skeleton reference`);
  }
  if (review && ci?.per_direction && m.meta.dir_suffix.some((direction) =>
    !m.gltf.animations.some((clip) => clip.name === `${code}_${direction}`))) {
    throw new Error(`${code}: missing a directional clip`);
  }
  const offsets = van && frames === van.frames && ci?.offsets !== "zero" ? van.offsets : null;
  const actionFrame = van && frames === van.frames ? van.action_frame : ci?.action_frame ?? 0;
  const fall = review && /^R[A-Z]$/.test(code) ? `B${code[1]}` : null;
  const lastFallFrame = fall ? (m.meta.clips[fall]?.frames ?? 0) - 1 : 0;
  if (fall && lastFallFrame < 0) throw new Error(`${code}: missing falling animation`);
  const ims: { idx: Uint8Array; w: number; h: number }[][] = [];
  let edge = false;
  for (let d = 0; d < 6; d++) {
    const row = [];
    for (let f = 0; f < frames; f++) {
      onStep?.(`${code}: facing ${d + 1}/6, frame ${f + 1}/${frames}`);
      await new Promise((res) => setTimeout(res, 0));
      const { c, s } = r.renderHiRes(fall ?? code, d, fall ? lastFallFrame : f, true);
      const p = framePx(c, s, r.setup.ss, Q);
      if (review && p.edge) throw new RenderBoundaryError(code, d, f);
      edge ||= p.edge;
      row.push(p);
    }
    ims.push(row);
  }
  const b = buildDirs(ims, r.setup.anchor_px, r.setup.ss, offsets);
  const specks = cleanSpecks(b.dirs);
  if (review) {
    // These GLB actions deliberately hide the body. Their extra VFX are not modeled.
    const vanishingDeath = ["BJ", "BK", "BL", "BM"].includes(code);
    const vanishedCorpse = ["RJ", "RK", "RL", "RM"].includes(code);
    for (const [direction, track] of b.dirs.entries()) {
      for (const [frame, sprite] of track.entries()) {
        const mayBeEmpty = vanishedCorpse || (vanishingDeath && frame > 0);
        if ((!mayBeEmpty && !sprite.px.some(Boolean)) || !sprite.px.includes(0) || sprite.px.some((index) => index >= 228)) {
          throw new Error(`${code}: invalid transparency or palette in facing ${direction + 1}, frame ${frame + 1}`);
        }
      }
    }
  }
  const bytes = encodeFrm(fps, actionFrame, b.dirs, b.sx, b.sy);
  const ms = performance.now() - t0;
  return { name: `${name6}${code}.FRM`, bytes, code, ms, perFrameMs: ms / (6 * frames), specksRemoved: specks, edgeWarn: edge };
}
