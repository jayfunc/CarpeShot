import { spawn } from "node:child_process";
import { promises as dns } from "node:dns";
import net from "node:net";
import path from "node:path";
import { NextResponse } from "next/server";

export const maxDuration = 60;

function isPrivateIp(ip: string): boolean {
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

async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Invalid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only http and https URLs are supported");
  }
  const host = url.hostname.toLowerCase();
  if (!host) throw new Error("Invalid URL");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("This host is not allowed");
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error("This host is not allowed");
    return url;
  }
  let addresses;
  try {
    addresses = await dns.lookup(host, { all: true });
  } catch {
    throw new Error("Could not resolve the host");
  }
  if (!addresses.length || addresses.some((entry) => isPrivateIp(entry.address))) {
    throw new Error("This host is not allowed");
  }
  return url;
}

interface WorkerResult {
  ok?: boolean;
  dataUrl?: string;
  error?: string;
  code?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
    if (!body || typeof body.url !== "string" || !body.url.trim()) {
      return NextResponse.json({ error: "Missing URL" }, { status: 400 });
    }
    const url = await assertPublicUrl(body.url.trim());
    const workerPath = path.join(process.cwd(), "tools", "capture-worker.mjs");
    const result = await new Promise<{ code: number; stdout: string }>((resolve) => {
      const child = spawn(process.execPath, [workerPath, url.toString()], {
        cwd: process.cwd(),
      });
      let stdout = "";
      const timer = setTimeout(() => child.kill("SIGKILL"), 45_000);
      child.stdout.on("data", (chunk: Buffer) => {
        stdout += String(chunk);
        if (stdout.length > 20_000_000) child.kill("SIGKILL");
      });
      child.stderr.on("data", () => {});
      child.on("close", (code) => {
        clearTimeout(timer);
        resolve({ code: code ?? 1, stdout });
      });
      child.on("error", () => {
        clearTimeout(timer);
        resolve({ code: 1, stdout: "" });
      });
    });
    const lastLine = result.stdout.trim().split("\n").filter(Boolean).pop() ?? "";
    let parsed: WorkerResult = {};
    try {
      parsed = JSON.parse(lastLine) as WorkerResult;
    } catch {
      // fall through to a generic error
    }
    if (!parsed.ok || typeof parsed.dataUrl !== "string") {
      const playwrightMissing = parsed.code === "PLAYWRIGHT_MISSING";
      return NextResponse.json(
        {
          error: playwrightMissing
            ? "URL capture needs Playwright. Run `npm run capture:setup` once, then retry."
            : parsed.error ?? "Capture failed",
          code: parsed.code,
        },
        { status: 500 },
      );
    }
    if (!parsed.dataUrl.startsWith("data:image/")) {
      return NextResponse.json({ error: "Unexpected capture output" }, { status: 500 });
    }
    return NextResponse.json({ dataUrl: parsed.dataUrl });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Capture failed" },
      { status: 400 },
    );
  }
}
