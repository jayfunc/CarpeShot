import type { Scene, Shot } from "./scene/types";
import { orderedLayers } from "./scene/ops";
import { evaluateTiming } from "./scene/timing";
import { extractPalette, loadPaletteImage } from "./palette";
import { resolveDuration, seekVideo } from "./video";

const CELL = 96;
const frameCache = new Map<string, string[]>();
const samplerCache = new Map<string, Promise<HTMLVideoElement>>();

function loadSampler(src: string): Promise<HTMLVideoElement> {
  const cached = samplerCache.get(src);
  if (cached) return cached;
  const pending = new Promise<HTMLVideoElement>((resolve, reject) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.crossOrigin = "anonymous";
    video.addEventListener("loadeddata", () => resolve(video), { once: true });
    video.addEventListener(
      "error",
      () => {
        samplerCache.delete(src);
        reject(new Error("Could not load the video frame"));
      },
      { once: true },
    );
    video.src = src;
    video.load();
  });
  samplerCache.set(src, pending);
  return pending;
}

/** Topmost screenshot still visible at `time`, so the palette follows what the scene shows. */
function topVisibleShot(scene: Scene, time: number): Shot | undefined {
  const shots = orderedLayers(scene).flatMap((layer) =>
    layer.kind === "shot" ? [layer.shot] : [],
  );
  for (let index = shots.length - 1; index >= 0; index -= 1) {
    const shot = shots[index];
    if (shot.visible === false) continue;
    if (!shot.video?.src && !shot.src) continue;
    if (evaluateTiming(shot.timing, time, scene.artboard).hidden) continue;
    return shot;
  }
  return undefined;
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number,
): void {
  if (!width || !height) return;
  const scale = Math.max(CELL / width, CELL / height);
  const w = width * scale;
  const h = height * scale;
  ctx.drawImage(source, (CELL - w) / 2, (CELL - h) / 2, w, h);
}

/**
 * Palette of the top visible screenshot at `time`. Videos are seeked to the same
 * frame the export samples, so authored background keys match the rendered video.
 */
export async function extractFramePalette(
  scene: Scene,
  time: number,
  count = 6,
): Promise<string[]> {
  const shot = topVisibleShot(scene, time);
  if (!shot) return [];
  const src = shot.video?.src ?? shot.src;
  if (!src) return [];

  const bucket = Math.round(time * 10) / 10;
  const key = `frame:${src.slice(-48)}:${bucket}:${count}`;
  const cached = frameCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = CELL;
  canvas.height = CELL;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];

  if (shot.video?.src) {
    const video = await loadSampler(shot.video.src).catch(() => null);
    if (!video) return [];
    const duration = await resolveDuration(video);
    await seekVideo(video, bucket % Math.max(duration, 0.001));
    drawCover(ctx, video, video.videoWidth, video.videoHeight);
  } else {
    const image = await loadPaletteImage(shot.src).catch(() => null);
    if (!image) return [];
    drawCover(ctx, image, image.width, image.height);
  }

  const colors = extractPalette(canvas, key, count);
  if (colors.length) frameCache.set(key, colors);
  return colors;
}
