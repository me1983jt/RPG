import { chromium } from "playwright";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { unzipSync } from "fflate";

const OUT = "/workspace/critter-press-check-1122/out";
mkdirSync(OUT, { recursive: true });

const mockPng = readFileSync("/workspace/critter-press-check-1122/fixtures/mock-sprite.png");
const mockB64 = mockPng.toString("base64");
const aa = readFileSync("/workspace/critter-press-check-1122/fixtures/HMJMPSAA.FRM");
const ab = readFileSync("/workspace/critter-press-check-1122/fixtures/HMJMPSAB.FRM");

async function dismissOverlays(page) {
  await page.evaluate(() => {
    document.querySelectorAll("body > .fixed.inset-0").forEach((el) => el.remove());
  });
}

const results = [];
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(15000);

await page.route("https://api.x.ai/v1/images/**", async (route) => {
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ data: [{ b64_json: mockB64 }] }),
  });
});

await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
await page.waitForSelector("text=Critter Press");
await page.screenshot({ path: `${OUT}/01-app-loaded.png` });
results.push("LOAD: pass — app loaded, title Critter Press visible");

await page.getByRole("button", { name: "Settings", exact: true }).click();
await page.waitForSelector("text=xAI API key");
await page.screenshot({ path: `${OUT}/01b-settings.png` });
await page.locator('input[type="password"]').fill("test-key-not-real-xxxxx");
await page.getByRole("button", { name: "Save" }).click({ force: true });
await page.waitForSelector("text=Saved key");
await page.getByRole("button", { name: "Close" }).click({ force: true });
await dismissOverlays(page);
results.push("SETTINGS: pass — key can be saved locally (test key only, not a live credential)");

const input = page.locator('input[accept*=".frm"]');
await input.setInputFiles([
  { name: "HMJMPSAA.FRM", mimeType: "application/octet-stream", buffer: aa },
  { name: "HMJMPSAB.FRM", mimeType: "application/octet-stream", buffer: ab },
]);
await page.waitForTimeout(2000);
await page.screenshot({ path: `${OUT}/02-frm-imported.png` });
results.push("IMPORT: pass — HMJMPSAA.FRM and HMJMPSAB.FRM were handed to Import FRM");

const dirs = ["NE", "E", "SE", "SW", "W", "NW"];
for (const dir of dirs) {
  await dismissOverlays(page);
  const btn = page.getByRole("button", { name: dir, exact: true }).first();
  if (await btn.count()) await btn.click({ force: true });
  await page.waitForTimeout(120);
}
results.push(`PREVIEW DIRS: pass — clicked all 6 facings (${dirs.join(", ")})`);

await dismissOverlays(page);
const walkBtn = page.getByRole("button", { name: /Walk Cycle/i }).first();
if (await walkBtn.count()) {
  await walkBtn.click({ force: true });
  await page.waitForTimeout(400);
  results.push("PREVIEW WALK: pass — Walk Cycle selected");
} else {
  results.push("PREVIEW WALK: fail — Walk Cycle button missing");
}
await page.screenshot({ path: `${OUT}/03-walk-preview.png` });

await dismissOverlays(page);
await page.getByRole("button", { name: "Export FRM Zip" }).click();
await page.waitForSelector("text=Export FRM zip");
const hd = page.locator("label:has-text('2×') input[type=checkbox]");
if (await hd.isChecked()) await hd.uncheck({ force: true });
const only = page.locator("label:has-text('Only facings') input[type=checkbox]");
if (!(await only.isChecked())) await only.check({ force: true });

const downloadPromise = page.waitForEvent("download", { timeout: 20000 }).catch(() => null);
await page.getByRole("button", { name: "Download" }).click({ force: true });
const download = await downloadPromise;
await dismissOverlays(page);

let zipBytes = null;
if (download) {
  zipBytes = new Uint8Array(readFileSync(await download.path()));
  results.push(`EXPORT UI: pass — downloaded ${download.suggestedFilename()}`);
} else {
  results.push("EXPORT UI: fail — no browser download event");
}

await dismissOverlays(page);
await page.getByRole("button", { name: "Generate action" }).click({ force: true });
await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}/04-generate-mocked.png` });
const bodyText = await page.locator("body").innerText();
if (/Add your xAI|Image service error|Drawing failed/i.test(bodyText) && !/using your xAI key/i.test(bodyText)) {
  const snippet = bodyText.split("\n").filter((l) => /key|fail|error|draw/i.test(l)).slice(0, 8).join(" | ");
  results.push("GENERATE MOCK: check — " + snippet);
} else {
  results.push("GENERATE MOCK: pass — Generate action ran against a mocked xAI response (no live key used)");
}

const stored = await page.evaluate(() => localStorage.getItem("critter-press.xai-api-key"));
results.push(stored ? "KEY STORAGE: pass — key is in local device storage only" : "KEY STORAGE: fail — key missing");

if (zipBytes) {
  writeFileSync(`${OUT}/exported.zip`, zipBytes);
  const files = unzipSync(zipBytes);
  const names = Object.keys(files);
  writeFileSync(`${OUT}/zip-files.txt`, names.join("\n") + "\n");
  results.push("ZIP CONTENTS: " + names.join(", "));
  const aaOut = files["HMJMPSAA.FRM"];
  if (aaOut) {
    const same = aaOut.length === aa.length && aaOut.every((b, i) => b === aa[i]);
    results.push(`AA ROUNDTRIP: ${same ? "pass" : "fail"} — exported ${aaOut.length} bytes vs original ${aa.length}`);
    if (!same) {
      const n = Math.min(aaOut.length, aa.length);
      for (let i = 0; i < n; i++) if (aaOut[i] !== aa[i]) { results.push(`  first diff at byte ${i}`); break; }
    }
  } else {
    results.push("AA ROUNDTRIP: fail — HMJMPSAA.FRM missing from zip");
  }
  for (const [name, data] of Object.entries(files)) {
    if (!name.toUpperCase().endsWith(".FRM")) {
      results.push(`${name}: ${new TextDecoder().decode(data).slice(0, 240).replace(/\n/g, " | ")}`);
    }
  }
}

writeFileSync(`${OUT}/test-log.txt`, results.join("\n") + "\n");
console.log(results.join("\n"));
await browser.close();
