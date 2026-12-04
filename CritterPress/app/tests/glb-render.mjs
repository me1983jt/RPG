// Headless Chrome: render FRMs from bundled GLBs entirely in the browser, save them for Python validation.
import { chromium } from "playwright";
import fs from "node:fs";
const URL_ = process.env.URL ?? "http://localhost:5174/render-test.html";
const OUT = process.env.OUT ?? "/workspace/fo2-civ3d/glb/browser_frm"; fs.mkdirSync(OUT, { recursive: true });
const jobs = JSON.parse(process.env.JOBS ?? '[["MF3DCV",["AA","AB"]],["MFCIVF",["AA","AB"]]]');
const look = JSON.parse(process.env.LOOK ?? "{}");
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(m.text()); });
await page.goto(URL_); await page.waitForFunction(() => window.fo2ready);
const report = {};
for (const [name, codes] of jobs) {
  const r = await page.evaluate(([n, c, l]) => window.fo2test(`./models/${n}.glb`, c, n, l), [name, codes, look]);
  for (const f of r.out) { fs.writeFileSync(`${OUT}/${f.name}`, Buffer.from(f.bytes, "base64")); delete f.bytes; }
  report[name] = r; console.log(name, JSON.stringify({ ...r, out: r.out.map((f) => ({ name: f.name, ms: Math.round(f.ms), perFrameMs: Math.round(f.perFrameMs), specks: f.specksRemoved, edge: f.edgeWarn })) }));
}
fs.writeFileSync(`${OUT}/browser_report.json`, JSON.stringify({ report, errors }, null, 1));
console.log("errors:", JSON.stringify(errors.slice(0, 10)));
await browser.close();
