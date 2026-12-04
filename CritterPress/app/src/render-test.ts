// Headless test entry: window.fo2test(modelUrl, codes, name, look) -> base64 FRMs + timings
import { IsoRenderer, loadModel, loadSetup, makeFrm, DEFAULT_LOOK, type Look } from "@/lib/fo2-render/renderer";
function b64(u: Uint8Array) { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }
let R: IsoRenderer | null = null;
(window as any).fo2test = async (url: string, codes: string[], name: string, look?: Partial<Look>) => {
  const { setup, timing } = await loadSetup();
  const t0 = performance.now(); const buf = await (await fetch(url)).arrayBuffer(); const m = await loadModel(buf, name); const tLoad = performance.now() - t0;
  if (!R) R = new IsoRenderer(setup, { ...DEFAULT_LOOK });
  R.look = { ...DEFAULT_LOOK, ...(look ?? {}) }; R.applyLook(); R.setModel(m);
  const out = [];
  for (const c of codes) { const f = await makeFrm(R, timing, c, name); out.push({ ...f, bytes: b64(f.bytes) }); }
  const gl = R.renderer.getContext(); const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  return { tLoad, clips: m.gltf.animations.map((a) => `${a.name}:${a.duration.toFixed(2)}`), codes: m.codes, gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "?", out };
};
(window as any).fo2ready = true;
