const cache = new Map<string, string[]>();

type RGB = [number, number, number];

function dist2(a: RGB, b: RGB): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

export function toHex([r, g, b]: RGB): string {
  const clamp = (value: number) => Math.min(255, Math.max(0, Math.round(value)));
  return `#${((clamp(r) << 16) | (clamp(g) << 8) | clamp(b)).toString(16).padStart(6, "0")}`;
}

export function parseHex(hex: string): RGB {
  const value = hex.replace("#", "");
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

function mix(hex: string, target: RGB, amount: number): string {
  const [r, g, b] = parseHex(hex);
  return toHex([
    r + (target[0] - r) * amount,
    g + (target[1] - g) * amount,
    b + (target[2] - b) * amount,
  ]);
}

export function lighten(hex: string, amount: number): string {
  return mix(hex, [255, 255, 255], amount);
}

export function darken(hex: string, amount: number): string {
  return mix(hex, [0, 0, 0], amount);
}

function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export type PaletteSource = HTMLImageElement | HTMLCanvasElement;

export function extractPalette(
  image: PaletteSource,
  key: string,
  count = 6,
): string[] {
  const cached = cache.get(key);
  if (cached) return cached;
  const size = 72;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(image, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;
  const pixels: RGB[] = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 160) continue;
    pixels.push([data[i], data[i + 1], data[i + 2]]);
  }
  if (!pixels.length) return [];

  const k = Math.min(count, pixels.length);
  let centroids: RGB[] = [pixels[Math.floor(pixels.length / 2)]];
  while (centroids.length < k) {
    let bestPixel = pixels[0];
    let bestDistance = -1;
    for (let index = 0; index < pixels.length; index += 2) {
      const pixel = pixels[index];
      let nearest = Infinity;
      for (const centroid of centroids) {
        const distance = dist2(pixel, centroid);
        if (distance < nearest) nearest = distance;
      }
      if (nearest > bestDistance) {
        bestDistance = nearest;
        bestPixel = pixel;
      }
    }
    centroids.push([...bestPixel] as RGB);
  }
  const assignments = new Array<number>(pixels.length).fill(0);
  for (let iteration = 0; iteration < 16; iteration += 1) {
    let changed = false;
    for (let index = 0; index < pixels.length; index += 1) {
      let best = 0;
      let bestDistance = Infinity;
      for (let centroid = 0; centroid < centroids.length; centroid += 1) {
        const distance = dist2(pixels[index], centroids[centroid]);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = centroid;
        }
      }
      if (assignments[index] !== best) {
        assignments[index] = best;
        changed = true;
      }
    }
    const sums: Array<[number, number, number, number]> = centroids.map(() => [0, 0, 0, 0]);
    for (let index = 0; index < pixels.length; index += 1) {
      const bucket = sums[assignments[index]];
      const pixel = pixels[index];
      bucket[0] += pixel[0];
      bucket[1] += pixel[1];
      bucket[2] += pixel[2];
      bucket[3] += 1;
    }
    centroids = centroids.map((centroid, index) => {
      const [r, g, b, n] = sums[index];
      return n ? ([r / n, g / n, b / n] as RGB) : centroid;
    });
    if (!changed && iteration > 2) break;
  }

  const counts = centroids.map(() => 0);
  for (const assignment of assignments) counts[assignment] += 1;
  const entries = centroids
    .map((centroid, index) => ({ centroid, count: counts[index] }))
    .filter((entry) => entry.count > 2)
    .sort((a, b) => b.count - a.count);

  const merged: typeof entries = [];
  for (const entry of entries) {
    if (merged.some((item) => dist2(item.centroid, entry.centroid) < 14 * 14)) continue;
    merged.push(entry);
  }

  const colors = merged.slice(0, count).map((entry) => toHex(entry.centroid));
  if (colors.length === 1) colors.push(lighten(colors[0], 0.22));
  cache.set(key, colors);
  return colors;
}

function hueOf(hex: string): number {
  const [r, g, b] = parseHex(hex).map((value) => value / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) return 0;
  let hue = 0;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  return (hue * 60 + 360) % 360;
}

export function paletteGradient(palette: string[]): { from: string; to: string } {
  if (palette.length < 2) {
    return { from: palette[0] ?? "#6366f1", to: lighten(palette[0] ?? "#6366f1", 0.35) };
  }
  // Keep mid-tone, saturated clusters so the gradient skips screenshot
  // whites/blacks, then pair the dominant color with the closest hue.
  const vivid = palette.filter((color) => {
    const [r, g, b] = parseHex(color);
    const lightness = luminance(color);
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    return lightness > 32 && lightness < 234 && chroma > 14;
  });
  const pool = vivid.length ? vivid : palette;
  const primary = pool[0];
  let partner: string | null = null;
  let bestHueDistance = Infinity;
  for (const color of pool.slice(1)) {
    const raw = Math.abs(hueOf(primary) - hueOf(color));
    const distance = Math.min(raw, 360 - raw);
    if (distance < bestHueDistance) {
      bestHueDistance = distance;
      partner = color;
    }
  }
  if (!partner || bestHueDistance > 75) {
    partner = lighten(primary, 0.4);
  }
  let [lighter, darker] =
    luminance(primary) >= luminance(partner)
      ? ([primary, partner] as [string, string])
      : ([partner, primary] as [string, string]);
  if (luminance(lighter) - luminance(darker) < 22) {
    darker = darken(darker, 0.16);
    lighter = lighten(lighter, 0.06);
  }
  return { from: lighten(lighter, 0.04), to: lighten(darker, 0.04) };
}

export function paletteRandomPair(palette: string[]): { from: string; to: string } {
  if (palette.length < 2) {
    return { from: palette[0] ?? "#6366f1", to: lighten(palette[0] ?? "#6366f1", 0.3) };
  }
  const first = Math.floor(Math.random() * palette.length);
  let second = Math.floor(Math.random() * palette.length);
  if (second === first) second = (second + 1) % palette.length;
  const a = palette[first];
  const b = palette[second];
  return luminance(a) >= luminance(b) ? { from: a, to: b } : { from: b, to: a };
}

interface HSL {
  h: number;
  s: number;
  l: number;
}

function rgbToHsl([r, g, b]: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return { h: 0, s: 0, l };
  const s = delta / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max === rn) h = ((gn - bn) / delta) % 6;
  else if (max === gn) h = (bn - rn) / delta + 2;
  else h = (rn - gn) / delta + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  if (hp < 1) [r, g, b] = [c, x, 0];
  else if (hp < 2) [r, g, b] = [x, c, 0];
  else if (hp < 3) [r, g, b] = [0, c, x];
  else if (hp < 4) [r, g, b] = [0, x, c];
  else if (hp < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = l - c / 2;
  return toHex([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
}

/** Picks the palette colour that works best as a UI accent, tuned per theme. */
export function accentForTheme(palette: string[], theme: "light" | "dark"): string {
  const fallback = theme === "dark" ? "#457c6f" : "#33665c";
  if (!palette.length) return fallback;
  let bestHsl: HSL | null = null;
  let bestScore = -Infinity;
  palette.forEach((hex, index) => {
    const hsl = rgbToHsl(parseHex(hex));
    if (hsl.s < 0.15 || hsl.l < 0.12 || hsl.l > 0.92) return;
    const midTone = 1 - Math.abs(hsl.l - 0.5) * 1.2;
    const dominance = (palette.length - index) * 0.06;
    const score = hsl.s * 0.9 + midTone * 0.6 + dominance;
    if (score > bestScore) {
      bestScore = score;
      bestHsl = hsl;
    }
  });
  if (!bestHsl) return fallback;
  const hsl = bestHsl as HSL;
  const saturation = Math.min(0.55, Math.max(0.28, hsl.s));
  const lightness = theme === "dark" ? 0.42 : 0.32;
  return hslToHex(hsl.h, saturation, lightness);
}

export function accentRingForTheme(accent: string, theme: "light" | "dark"): string {
  const hsl = rgbToHsl(parseHex(accent));
  return hslToHex(hsl.h, hsl.s, theme === "dark" ? hsl.l + 0.16 : hsl.l + 0.22);
}

function hashKey(input: string): string {
  let value = 5381;
  for (let i = 0; i < input.length; i += 1) {
    value = ((value << 5) + value + input.charCodeAt(i)) | 0;
  }
  return (value >>> 0).toString(36);
}

const paletteImageCache = new Map<string, Promise<HTMLImageElement>>();

export function loadPaletteImage(src: string): Promise<HTMLImageElement> {
  let pending = paletteImageCache.get(src);
  if (!pending) {
    pending = new Promise((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onload = () => resolve(image);
      image.onerror = () => {
        paletteImageCache.delete(src);
        reject(new Error("Could not load image for palette"));
      };
      image.src = src;
    });
    paletteImageCache.set(src, pending);
  }
  return pending;
}

/** Extracts one palette merged from every visible foreground screenshot. */
export async function extractScenePalette(
  shots: Array<{ src: string; visible?: boolean; width: number; height: number }>,
  count = 6,
): Promise<string[]> {
  const list = shots
    .filter((shot) => shot.src && shot.visible !== false)
    .sort((a, b) => b.width * b.height - a.width * a.height)
    .slice(0, 6);
  if (!list.length) return [];
  const key = "scene:" + hashKey(list.map((shot) => shot.src.slice(-48)).join("|")) + ":" + list.length;
  const cached = cache.get(key);
  if (cached && cached.length) return cached;

  const images = await Promise.all(
    list.map((shot) => loadPaletteImage(shot.src).catch(() => null)),
  );
  const valid = images.filter((image): image is HTMLImageElement => Boolean(image));
  if (!valid.length) return [];

  const cell = 96;
  const canvas = document.createElement("canvas");
  canvas.width = cell * valid.length;
  canvas.height = cell;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  valid.forEach((image, index) => {
    const scale = Math.max(cell / image.width, cell / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(index * cell, 0, cell, cell);
    ctx.clip();
    ctx.drawImage(
      image,
      index * cell + (cell - width) / 2,
      (cell - height) / 2,
      width,
      height,
    );
    ctx.restore();
  });
  return extractPalette(canvas, key, count);
}
