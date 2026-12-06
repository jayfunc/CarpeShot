import type { PatternId } from "@/lib/scene/types";

const cache = new Map<string, string>();
const CELL = 64;
const SPACING = 32;

export function patternDataUrl(id: PatternId, color: string): string {
  if (id === "none") return "";
  const key = `${id}:${color}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = CELL;
  canvas.height = CELL;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";

  if (id === "dots") {
    ctx.beginPath();
    ctx.arc(SPACING / 2, SPACING / 2, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === "grid") {
    ctx.beginPath();
    ctx.moveTo(0.5, 0);
    ctx.lineTo(0.5, CELL);
    ctx.moveTo(0, 0.5);
    ctx.lineTo(CELL, 0.5);
    ctx.stroke();
  } else if (id === "lines") {
    ctx.beginPath();
    ctx.moveTo(-SPACING, CELL + SPACING);
    ctx.lineTo(CELL + SPACING, -SPACING);
    ctx.moveTo(-SPACING + SPACING, CELL + SPACING);
    ctx.lineTo(CELL + SPACING, -SPACING + SPACING);
    ctx.stroke();
  } else if (id === "cross") {
    const c = SPACING / 2;
    ctx.beginPath();
    ctx.moveTo(c - 6, c);
    ctx.lineTo(c + 6, c);
    ctx.moveTo(c, c - 6);
    ctx.lineTo(c, c + 6);
    ctx.stroke();
  }

  const url = canvas.toDataURL("image/png");
  cache.set(key, url);
  return url;
}
