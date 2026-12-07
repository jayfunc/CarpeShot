import type { Scene } from "@/lib/scene/types";
import { annotationBounds } from "@/lib/scene/ops";
import { clamp } from "@/lib/utils";

export const BACKDROP_PARALLAX_LIMIT = 0.04;

export function backdropParallaxOffset(scene: Scene): { x: number; y: number } {
  const { width, height } = scene.artboard;
  if (!scene.backdrop?.parallax || !(width > 0) || !(height > 0)) return { x: 0, y: 0 };

  let x = 0;
  let y = 0;
  let weight = 0;
  const add = (
    bounds: { x: number; y: number; width: number; height: number },
    opacity: number,
    tilt?: { rx: number; ry: number },
  ) => {
    if (opacity <= 0) return;
    const cx = (bounds.x + bounds.width / 2 - width / 2) * 2 / width;
    const cy = (bounds.y + bounds.height / 2 - height / 2) * 2 / height;
    const rx = tilt?.rx ?? 0;
    const ry = tilt?.ry ?? 0;
    if (![cx, cy, rx, ry, opacity].every(Number.isFinite)) return;
    const influence = clamp(opacity, 0, 1);
    x += (clamp(cx, -1, 1) * 0.75 + clamp(ry / 45, -1, 1) * 0.25) * influence;
    y += (clamp(cy, -1, 1) * 0.75 + clamp(rx / 45, -1, 1) * 0.25) * influence;
    weight += influence;
  };

  for (const shot of scene.shots) {
    if (shot.visible !== false) add(shot, shot.opacity ?? 1, shot.tilt);
  }
  for (const node of scene.annotations) {
    if (node.visible !== false && (node.opacity ?? 1) > 0) {
      add(annotationBounds(node), node.opacity ?? 1, node.tilt);
    }
  }

  const divisor = Math.max(1, weight);
  return {
    x: x ? -clamp(x / divisor, -1, 1) * width * BACKDROP_PARALLAX_LIMIT : 0,
    y: y ? -clamp(y / divisor, -1, 1) * height * BACKDROP_PARALLAX_LIMIT : 0,
  };
}

const filterCache = new Map<string, HTMLCanvasElement>();

export function filterBackdropImage(
  src: string,
  image: HTMLImageElement,
  blur: number,
  saturation: number,
): HTMLImageElement | HTMLCanvasElement {
  const needsBlur = blur > 0.01;
  const needsSaturation = Math.abs(saturation - 1) > 0.01;
  if (!needsBlur && !needsSaturation) return image;
  const key = `${src}|${blur}|${saturation}`;
  const cached = filterCache.get(key);
  if (cached) return cached;
  const maxEdge = 2560;
  const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return image;
  const filterable = ctx as CanvasRenderingContext2D & { filter?: string };
  const filters: string[] = [];
  if (needsBlur) filters.push(`blur(${(blur * scale).toFixed(2)}px)`);
  if (needsSaturation) filters.push(`saturate(${saturation.toFixed(2)})`);
  if (typeof filterable.filter === "string") filterable.filter = filters.join(" ");
  ctx.drawImage(image, 0, 0, width, height);
  filterable.filter = "none";
  filterCache.set(key, canvas);
  return canvas;
}

export interface ShadowOverlayPreset {
  id: string;
  name: string;
}

export const SHADOW_OVERLAYS: ShadowOverlayPreset[] = [
  { id: "none", name: "None" },
  { id: "stripes", name: "Stripes" },
  { id: "blinds", name: "Blinds" },
  { id: "diagonal", name: "Diag" },
  { id: "grid", name: "Grid" },
  { id: "leaves", name: "Leaves" },
  { id: "blobs", name: "Blobs" },
  { id: "hatch", name: "Hatch" },
  { id: "bokeh", name: "Bokeh" },
  { id: "window", name: "Window" },
  { id: "lattice", name: "Lattice" },
  { id: "curtain", name: "Curtain" },
  { id: "ripples", name: "Ripples" },
  { id: "dunes", name: "Dunes" },
  { id: "bamboo", name: "Bamboo" },
];

export const SHADOW_OVERLAY_TILE = 640;

const overlayCache = new Map<string, { canvas: HTMLCanvasElement; url?: string }>();

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shadowOverlayCanvas(id: string): HTMLCanvasElement | undefined {
  if (id === "none" || !SHADOW_OVERLAYS.some((preset) => preset.id === id)) return undefined;
  const cached = overlayCache.get(id);
  if (cached) return cached.canvas;
  const size = SHADOW_OVERLAY_TILE;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  ctx.fillStyle = "rgba(0,0,0,0.9)";
  ctx.strokeStyle = "rgba(0,0,0,0.9)";

  if (id === "stripes") {
    ctx.filter = "blur(16px)";
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(-Math.PI / 4);
    for (let x = -size; x < size; x += 120) ctx.fillRect(x, -size, 58, size * 2);
    ctx.restore();
  } else if (id === "blinds") {
    ctx.filter = "blur(12px)";
    for (let y = 0; y < size; y += 110) ctx.fillRect(0, y, size, 54);
  } else if (id === "diagonal") {
    ctx.filter = "blur(5px)";
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(-Math.PI / 4);
    for (let x = -size; x < size; x += 48) ctx.fillRect(x, -size, 6, size * 2);
    ctx.restore();
  } else if (id === "grid") {
    ctx.filter = "blur(10px)";
    for (let x = 0; x < size; x += 80) ctx.fillRect(x, 0, 9, size);
    for (let y = 0; y < size; y += 80) ctx.fillRect(0, y, size, 9);
  } else if (id === "leaves") {
    ctx.filter = "blur(20px)";
    const random = seeded(1337);
    for (let i = 0; i < 16; i += 1) {
      ctx.beginPath();
      ctx.ellipse(
        random() * size,
        random() * size,
        40 + random() * 90,
        16 + random() * 40,
        random() * Math.PI,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  } else if (id === "blobs") {
    ctx.filter = "blur(80px)";
    const random = seeded(4242);
    for (let i = 0; i < 6; i += 1) {
      ctx.beginPath();
      ctx.arc(random() * size, random() * size, 80 + random() * 120, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === "hatch") {
    ctx.filter = "blur(4px)";
    ctx.save();
    ctx.translate(size / 2, size / 2);
    for (const angle of [-Math.PI / 4, Math.PI / 4]) {
      ctx.save();
      ctx.rotate(angle);
      for (let x = -size; x < size; x += 34) ctx.fillRect(x, -size, 4, size * 2);
      ctx.restore();
    }
    ctx.restore();
  } else if (id === "bokeh") {
    ctx.filter = "blur(22px)";
    const random = seeded(9001);
    for (let i = 0; i < 14; i += 1) {
      ctx.beginPath();
      ctx.arc(
        random() * size,
        random() * size,
        18 + random() * 70,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  } else if (id === "window") {
    ctx.filter = "blur(14px)";
    for (const x of [size / 4, (size * 3) / 4]) ctx.fillRect(x - 30, 0, 60, size);
    for (const y of [size / 4, (size * 3) / 4]) ctx.fillRect(0, y - 30, size, 60);
  } else if (id === "lattice") {
    ctx.filter = "blur(8px)";
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(Math.PI / 4);
    for (let x = -size; x < size; x += 96) ctx.fillRect(x, -size, 18, size * 2);
    for (let y = -size; y < size; y += 96) ctx.fillRect(-size, y, size * 2, 18);
    ctx.restore();
  } else if (id === "curtain") {
    ctx.filter = "blur(14px)";
    ctx.lineWidth = 54;
    for (let i = 0; i < 8; i += 1) {
      const baseX = i * (size / 8) + size / 16;
      ctx.beginPath();
      for (let y = 0; y <= size; y += 12) {
        const x = baseX + Math.sin((y / size) * Math.PI * 2 + i) * 24;
        if (y === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (id === "ripples") {
    ctx.filter = "blur(7px)";
    ctx.lineWidth = 12;
    for (const cx of [0, size]) {
      for (const cy of [0, size]) {
        for (let radius = 70; radius < size * 0.52; radius += 88) {
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
  } else if (id === "dunes") {
    ctx.filter = "blur(12px)";
    ctx.lineWidth = 48;
    for (let i = 0; i < 3; i += 1) {
      const baseY = (i + 0.5) * (size / 3);
      ctx.beginPath();
      for (let x = 0; x <= size; x += 12) {
        const y = baseY + Math.sin((x / size) * Math.PI * 4) * 58;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (id === "bamboo") {
    const random = seeded(606);
    const stems = 5;
    const stemX: number[] = [];
    ctx.filter = "blur(8px)";
    for (let i = 0; i < stems; i += 1) {
      const x = (i + 0.5) * (size / stems) + (random() - 0.5) * 30;
      stemX.push(x);
      ctx.fillRect(x - 8, 0, 16, size);
    }
    ctx.filter = "blur(10px)";
    for (const x of stemX) {
      for (let cluster = 0; cluster < 3; cluster += 1) {
        const cy = 60 + random() * (size - 140);
        const dir = random() < 0.5 ? -1 : 1;
        for (let leaf = 0; leaf < 4; leaf += 1) {
          ctx.beginPath();
          ctx.ellipse(
            x + dir * (16 + leaf * 16),
            cy + leaf * 9 - 12,
            26 + random() * 12,
            7 + random() * 3,
            dir * (0.5 + leaf * 0.12) + (random() - 0.5) * 0.2,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
    }
  }

  overlayCache.set(id, { canvas });
  return canvas;
}

export function shadowOverlayDataUrl(id: string): string {
  const canvas = shadowOverlayCanvas(id);
  const cached = overlayCache.get(id);
  if (!canvas || !cached) return "";
  return cached.url ??= canvas.toDataURL("image/png");
}
