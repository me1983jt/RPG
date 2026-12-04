import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 915, height: 412 } }); const errs=[]; p.on("pageerror", e=>errs.push(String(e)));
await p.goto("http://127.0.0.1:4175/"); await p.waitForSelector("text=/Tap Make FRMs/");
await p.getByRole("button", { name: "More" }).click(); await p.getByRole("button", { name: /Picture → 3D/ }).click();
await p.waitForSelector("text=Drop a picture"); await p.screenshot({ path: "/workspace/critter-press-glb/test-shots/m7_picture_mode.png" });
console.log("picture mode OK", JSON.stringify(errs)); await b.close();
