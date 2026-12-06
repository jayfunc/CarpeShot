// Regenerates the PWA icons from src/app/icon.svg.
// Usage: node tools/make-icons.mjs
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const ROOT = path.resolve(import.meta.dirname, "..");
const source = await fs.readFile(path.join(ROOT, "src/app/icon.svg"), "utf8");

// Maskable icons are cropped by the OS to a circle: drop the tile corners and
// scale the mark into the central safe zone (80% diameter).
const maskable = source
  .replaceAll('rx="15"', 'rx="0"')
  .replace(
    '<g id="mark">',
    '<g id="mark" transform="translate(32 32) scale(0.82) translate(-32 -32)">',
  );

const targets = [
  { file: "public/icon-192.png", size: 192, svg: source },
  { file: "public/icon-512.png", size: 512, svg: source },
  { file: "public/icon-512-maskable.png", size: 512, svg: maskable },
];

const browser = await chromium.launch();
try {
  for (const { file, size, svg } of targets) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
    );
    await page.screenshot({ path: path.join(ROOT, file), omitBackground: true });
    console.log(`wrote ${file} (${size}x${size})`);
    await page.close();
  }
} finally {
  await browser.close();
}
