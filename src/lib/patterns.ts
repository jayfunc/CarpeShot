import type { PatternId } from "@/lib/scene/types";

const cache = new Map<PatternId, { color: string; canvas: HTMLCanvasElement }>();
const CELL = 64;
const SPACING = 32;

export function patternCanvas(id: PatternId, color: string): HTMLCanvasElement | undefined {
  if (id === "none") return undefined;
  const cached = cache.get(id);
  if (cached?.color === color) return cached.canvas;
  const canvas = document.createElement("canvas");
  canvas.width = CELL;
  canvas.height = CELL;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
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

  cache.set(id, { color, canvas });
  return canvas;
}
