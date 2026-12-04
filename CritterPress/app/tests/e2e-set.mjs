// Full-set import/export, mixed critter prefixes, .FR0-.FR5 split/join — headless Chrome, offline (no maker needed).
import { chromium } from "playwright";
const OUT = "/workspace/critter-press-3d/test-shots";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, acceptDownloads: true });
const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(process.env.URL ?? "http://localhost:8765/");
await page.waitForSelector("text=Drop a picture");
await page.locator("input[type=file]").setInputFiles([
  "/workspace/fo2-civilian/MFCIVL_complete_v3.zip",
  "/workspace/fo2-civ3d/test_inputs/MF3DCV_set.zip",
  "/workspace/fo2-civilian/ref/HMJMPSAB.FRM",
]);
await page.waitForSelector("text=/Loaded \\d+ FRM/", { timeout: 120000 });
console.log("import:", await page.locator(".sh-msg").innerText());
await page.screenshot({ path: `${OUT}/5_fullset_loaded.png` });
const save = async (name) => { const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Download zip/ }).click()]); await dl.saveAs(`${OUT}/${name}`); };
await save("roundtrip_all.zip");
await page.getByRole("button", { name: "More" }).click();
await page.getByRole("button", { name: "Also write .FR0–.FR5" }).click(); await page.waitForTimeout(500);
await page.getByRole("button", { name: "More" }).click();
await save("with_frx.zip");
await page.getByRole("button", { name: "More" }).click();
await page.getByRole("button", { name: "Clear set" }).click();
await page.locator("input[type=file]").setInputFiles(["/workspace/fo2-civ3d/test_inputs/only_frx.zip"]);
await page.waitForTimeout(800);
await page.getByRole("button", { name: "Join .FR0–.FR5 into .FRM" }).click(); await page.waitForTimeout(500);
await page.getByRole("button", { name: "More" }).click();
await page.screenshot({ path: `${OUT}/6_frx_joined.png` });
await save("joined.zip");
console.log("errors:", JSON.stringify(errors));
await browser.close();
