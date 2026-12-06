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
];

export const SHADOW_OVERLAY_TILE = 640;

const overlayCache = new Map<string, string>();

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

export function shadowOverlayDataUrl(id: string): string {
  if (!id || id === "none") return "";
  const cached = overlayCache.get(id);
  if (cached) return cached;
  const size = SHADOW_OVERLAY_TILE;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.fillStyle = "rgba(0,0,0,0.9)";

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
  }

  const url = canvas.toDataURL("image/png");
  overlayCache.set(id, url);
  return url;
}
