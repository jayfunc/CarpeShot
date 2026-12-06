// Captures the README screenshots (English + Chinese UI) from a running dev server.
// Usage: npm run dev, then node tools/readme-screenshots.mjs
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT_DIR = path.join(ROOT, "docs");
const BASE = process.env.CARPESHOT_URL ?? "http://localhost:3000";

const shots = [
  { lang: "en", file: "editor-en.png" },
  { lang: "zh", file: "editor-zh.png" },
];

const browser = await chromium.launch();
try {
  for (const { lang, file } of shots) {
    const context = await browser.newContext({
      viewport: { width: 1600, height: 1000 },
      deviceScaleFactor: 1,
    });
    await context.addInitScript((value) => {
      localStorage.setItem("carpeshot:lang", value);
      localStorage.setItem("carpeshot:theme", "dark");
    }, lang);
    const page = await context.newPage();
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.locator("canvas").first().waitFor({ state: "visible" });
    await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
    await page.waitForTimeout(2000);
    await fs.mkdir(OUT_DIR, { recursive: true });
    const out = path.join(OUT_DIR, file);
    await page.screenshot({ path: out });
    console.log(`wrote ${out}`);
    await context.close();
  }
} finally {
  await browser.close();
}
