// Optional headless capture worker. Requires Playwright:
//   npm run capture:setup
// The API route spawns this script so the web bundle does not depend on Playwright.

import net from "node:net";
import { lookup } from "node:dns/promises";

const target = process.argv[2];

function emit(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
  process.exit(0);
}

function fail(message, code) {
  process.stdout.write(`${JSON.stringify({ ok: false, error: message, code })}\n`);
  process.exit(1);
}

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const value = ip.toLowerCase();
    if (value === "::1" || value === "::") return true;
    if (value.startsWith("fe80") || value.startsWith("fc") || value.startsWith("fd")) return true;
    const mapped = value.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]);
    return false;
  }
  return true;
}

const hostCache = new Map();

async function isAllowed(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    if (!host) return false;
    if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
      return false;
    }
    if (hostCache.has(host)) return hostCache.get(host);
    let allowed;
    if (net.isIP(host)) {
      allowed = !isPrivateIp(host);
    } else {
      const addresses = await lookup(host, { all: true });
      allowed = addresses.length > 0 && !addresses.some((entry) => isPrivateIp(entry.address));
    }
    hostCache.set(host, allowed);
    return allowed;
  } catch {
    return false;
  }
}

if (!target) fail("Missing URL");

let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  fail("Playwright is not installed. Run `npm run capture:setup`.", "PLAYWRIGHT_MISSING");
}

if (!(await isAllowed(target))) fail("This host is not allowed");

let browser;
try {
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  await context.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith("data:") || url.startsWith("blob:")) {
      await route.continue();
      return;
    }
    if (await isAllowed(url)) await route.continue();
    else await route.abort();
  });
  const page = await context.newPage();
  try {
    await page.goto(target, { waitUntil: "networkidle", timeout: 30_000 });
  } catch {
    await page.goto(target, { waitUntil: "domcontentloaded", timeout: 30_000 });
  }
  await page.waitForTimeout(600);
  const buffer = await page.screenshot({ type: "png", fullPage: false });
  emit({ ok: true, dataUrl: `data:image/png;base64,${buffer.toString("base64")}` });
} catch (error) {
  fail(error instanceof Error ? error.message : "Capture failed");
} finally {
  if (browser) await browser.close().catch(() => {});
}
