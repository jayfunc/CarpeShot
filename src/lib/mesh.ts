export interface MeshPreset {
  id: string;
  name: string;
  colors: [string, string, string];
}

export const MESH_PRESETS: MeshPreset[] = [
  { id: "aurora", name: "Aurora", colors: ["#00c6ff", "#0072ff", "#7c3aed"] },
  { id: "sunset", name: "Sunset", colors: ["#ff9a9e", "#fda085", "#fad0c4"] },
  { id: "dusk", name: "Dusk", colors: ["#0f2027", "#2c5364", "#6366f1"] },
  { id: "mint", name: "Mint", colors: ["#d4fc79", "#96e6a1", "#22d3ee"] },
  { id: "peach", name: "Peach", colors: ["#f6d365", "#fda085", "#ff8fab"] },
  { id: "glacier", name: "Glacier", colors: ["#a1c4fd", "#c2e9fb", "#e0e7ff"] },
  { id: "ember", name: "Ember", colors: ["#f83600", "#f9d423", "#ff7a45"] },
  { id: "lavender", name: "Lavender", colors: ["#a18cd1", "#fbc2eb", "#8b5cf6"] },
];

const cache = new Map<string, string>();
const CACHE_LIMIT = 12;

function readCache(key: string): string | undefined {
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
  }
  return cached;
}

function writeCache(key: string, url: string) {
  cache.set(key, url);
  while (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

function hash(input: string): number {
  let value = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    value ^= input.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function meshDataUrl(id: string, colors?: [string, string, string]): string {
  const preset = MESH_PRESETS.find((item) => item.id === id) ?? MESH_PRESETS[0];
  const palette = colors ?? preset.colors;
  const cacheKey = `${id}|${palette.join(",")}`;
  const cached = readCache(cacheKey);
  if (cached) return cached;
  const width = 1600;
  const height = 1000;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const base = ctx.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, palette[0]);
  base.addColorStop(1, palette[2]);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  const blobs = document.createElement("canvas");
  blobs.width = width;
  blobs.height = height;
  const blobCtx = blobs.getContext("2d");
  if (blobCtx) {
    const random = mulberry32(hash(id));
    for (let i = 0; i < 6; i += 1) {
      const color = palette[i % palette.length];
      const cx = random() * width;
      const cy = random() * height;
      const radius = 320 + random() * 480;
      const gradient = blobCtx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      gradient.addColorStop(0, `${color}cc`);
      gradient.addColorStop(1, `${color}00`);
      blobCtx.fillStyle = gradient;
      blobCtx.beginPath();
      blobCtx.arc(cx, cy, radius, 0, Math.PI * 2);
      blobCtx.fill();
    }
    const filterable = ctx as CanvasRenderingContext2D & { filter?: string };
    if (typeof filterable.filter === "string") filterable.filter = "blur(80px)";
    ctx.drawImage(blobs, 0, 0);
    filterable.filter = "none";
  }

  const vignette = ctx.createLinearGradient(0, 0, 0, height);
  vignette.addColorStop(0, "rgba(255,255,255,0.08)");
  vignette.addColorStop(1, "rgba(0,0,0,0.12)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  const url = canvas.toDataURL("image/png");
  writeCache(cacheKey, url);
  return url;
}

export function meshCss(id: string, colors?: [string, string, string]): string {
  const preset = MESH_PRESETS.find((item) => item.id === id) ?? MESH_PRESETS[0];
  const palette = colors ?? preset.colors;
  return [
    `radial-gradient(at 20% 20%, ${palette[0]}, transparent 60%)`,
    `radial-gradient(at 80% 25%, ${palette[1]}, transparent 65%)`,
    `radial-gradient(at 50% 85%, ${palette[2]}, transparent 70%)`,
    palette[0],
  ].join(", ");
}
