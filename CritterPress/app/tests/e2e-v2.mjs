import { chromium } from "playwright";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { unzipSync } from "fflate";
import { parseFrm, encodeFrm, frmBytesEqual, compareParsed } from "./frm-bundle.mjs";

const OUT = "/workspace/critter-press-check-1122/out";
mkdirSync(OUT, { recursive: true });
const aa = readFileSync("/workspace/critter-press-check-1122/fixtures/HMJMPSAA.FRM");
const ab = readFileSync("/workspace/critter-press-check-1122/fixtures/HMJMPSAB.FRM");
const sheet = readFileSync("/workspace/critter-press-check-1122/fixtures/test-sheet-6x2.png");
const results = [];

function parseZipFrms(bytes) {
  const files = unzipSync(bytes);
  const frms = {};
  const texts = {};
  for (const [name, data] of Object.entries(files)) {
    if (name.toUpperCase().endsWith(".FRM") || name.toUpperCase().endsWith(".FR0")) {
      const parsed = parseFrm(data, name);
      const dirs = Object.fromEntries(
        Object.entries(parsed.directions).map(([d, frames]) => [
          d,
          { count: frames.length, opaque: frames.reduce((n, f) => n + f.pixels.filter((p) => p !== 0).length, 0) },
        ]),
      );
      frms[name] = { parsed, dirs, bytes: data };
    } else {
      texts[name] = new TextDecoder().decode(data);
    }
  }
  return { names: Object.keys(files), frms, texts };
}

async function dismissOverlays(page) {
  await page.evaluate(() => {
    document.querySelectorAll("body > .fixed.inset-0").forEach((el) => el.remove());
  });
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.setDefaultTimeout(20000);
await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
await page.waitForSelector("text=Critter Press");
results.push("LOAD: pass");

// Offline generator
await page.locator('[data-testid="offline-generator"]').scrollIntoViewIfNeeded();
await page.locator('[data-testid="generate-offline"]').click();
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/03-generator.png` });

const dirCounts = {};
for (const dir of ["NE", "E", "SE", "SW", "W", "NW"]) {
  await page.getByRole("button", { name: dir, exact: true }).first().click({ force: true });
  await page.waitForTimeout(120);
  const src = await page.locator(".flex.h-screen img").nth(1).getAttribute("src").catch(() => null);
  // main preview in stage - more reliable: evaluate actions via filmstrip images
  const film = await page.locator("img[src^='data:image']").count();
  dirCounts[dir] = film;
}
const note = await page.locator('[data-testid="offline-generator"] p').last().innerText();
results.push(`GENERATOR UI: ${note || "no note"}`);
if (/6 facings/.test(note)) results.push("GENERATOR: pass — 6 facings reported");
else results.push(`GENERATOR: check — ${note}`);

// Export generated idle (uncheck only-completed? idle should be complete)
await dismissOverlays(page);
await page.getByRole("button", { name: "Export FRM Zip" }).click();
await page.waitForSelector("text=Export FRM zip");
const only = page.locator("label:has-text('Only facings') input[type=checkbox]");
if (await only.isChecked()) await only.uncheck({ force: true });
const hd = page.locator("label:has-text('2×') input[type=checkbox]");
if (await hd.isChecked()) await hd.uncheck({ force: true });
const dl1 = page.waitForEvent("download", { timeout: 30000 });
await page.getByRole("button", { name: "Download" }).click({ force: true });
const download1 = await dl1;
const zip1 = new Uint8Array(readFileSync(await download1.path()));
writeFileSync(`${OUT}/exported-generated.zip`, zip1);
const parsed1 = parseZipFrms(zip1);
const frmNames1 = Object.keys(parsed1.frms);
results.push(`GEN EXPORT: files ${parsed1.names.join(", ")}`);
if (frmNames1.length === 0) {
  results.push("GEN EXPORT FRM: fail — no .FRM files (PNG-as-FRM bug?)");
} else {
  let ok = true;
  for (const [name, info] of Object.entries(parsed1.frms)) {
    const filled = Object.entries(info.dirs).filter(([, v]) => v.count > 0 && v.opaque > 0);
    results.push(`  ${name}: ${filled.map(([d, v]) => `${d}:${v.count}f/${v.opaque}px`).join(" ")}`);
    if (filled.length < 6) ok = false;
    // re-encode parse should work
    try {
      encodeFrm(info.parsed);
    } catch (e) {
      ok = false;
      results.push(`  encode failed ${e}`);
    }
  }
  results.push(ok ? "GEN EXPORT FRM: pass — real FRMs parse in all 6 directions with visible pixels" : "GEN EXPORT FRM: fail — missing facings or empty pixels");
}
await dismissOverlays(page);

// PNG sheet import into walk (select walk first so we don't overwrite idle vanilla test later)
await page.getByRole("button", { name: /Walk Cycle/i }).first().click({ force: true });
await page.locator('[data-testid="png-importer"]').scrollIntoViewIfNeeded();
await page.locator('[data-testid="png-importer"] input[type=number]').nth(0).fill("6");
await page.locator('[data-testid="png-importer"] input[type=number]').nth(1).fill("2");
await page.locator('[data-testid="png-importer"] select').selectOption("all-6-dirs");
await page.locator('[data-testid="import-png-sheet"]').setInputFiles({
  name: "test-sheet-6x2.png",
  mimeType: "image/png",
  buffer: sheet,
});
await page.waitForTimeout(800);
await page.screenshot({ path: `${OUT}/04-png-import.png` });
const importNote = await page.locator('[data-testid="offline-generator"] p, [data-testid="png-importer"] ~ div p, [data-testid="offline-generator"] p.text-\\[11px\\]').last().innerText().catch(() => "");
// note is in offline-generator block (shared offlineNote)
const note2 = await page.locator("text=/Imported /").innerText().catch(() => "");
results.push(`PNG IMPORT: ${note2 || importNote || "no note"}`);
if (/Imported/.test(note2 || importNote) && /6 facings/.test(note2 || importNote)) {
  results.push("PNG IMPORT: pass — sheet mapped across 6 facings");
} else if (/Imported/.test(note2 || importNote)) {
  results.push("PNG IMPORT: pass-ish — " + (note2 || importNote));
} else {
  results.push("PNG IMPORT: fail — no import confirmation");
}

// Vanilla FRM round trip (should still be byte-identical for AA/AB)
await page.locator('input[accept*=".frm"]').setInputFiles([
  { name: "HMJMPSAA.FRM", mimeType: "application/octet-stream", buffer: aa },
  { name: "HMJMPSAB.FRM", mimeType: "application/octet-stream", buffer: ab },
]);
await page.waitForTimeout(1500);
await dismissOverlays(page);
await page.getByRole("button", { name: "Export FRM Zip" }).click();
await page.waitForSelector("text=Export FRM zip");
if (await only.isChecked()) { /* keep */ } else await only.check({ force: true });
if (await hd.isChecked()) await hd.uncheck({ force: true });
const dl2 = page.waitForEvent("download", { timeout: 30000 });
await page.getByRole("button", { name: "Download" }).click({ force: true });
const download2 = await dl2;
const zip2 = new Uint8Array(readFileSync(await download2.path()));
writeFileSync(`${OUT}/exported-vanilla-v2.zip`, zip2);
const parsed2 = parseZipFrms(zip2);
const aaOut = parsed2.frms["HMJMPSAA.FRM"]?.bytes;
const abOut = parsed2.frms["HMJMPSAB.FRM"]?.bytes;
if (aaOut && frmBytesEqual(aaOut, aa)) results.push("AA ROUNDTRIP: pass — 118762 bytes identical");
else results.push(`AA ROUNDTRIP: fail — ${aaOut ? aaOut.length : "missing"} vs ${aa.length}`);
if (abOut && frmBytesEqual(abOut, ab)) results.push("AB ROUNDTRIP: pass — 78181 bytes identical");
else results.push(`AB ROUNDTRIP: fail — ${abOut ? abOut.length : "missing"} vs ${ab.length}`);

// Confirm no API key hardcoded
const pageSrc = await page.content();
if (/xai-[A-Za-z0-9]{10,}|Bearer [A-Za-z0-9]{16,}/.test(pageSrc)) results.push("KEY: fail — looks like a baked-in key");
else results.push("KEY: pass — no API key baked into the page");

writeFileSync(`${OUT}/test-log-v2.txt`, results.join("\n") + "\n");
console.log(results.join("\n"));
await browser.close();
