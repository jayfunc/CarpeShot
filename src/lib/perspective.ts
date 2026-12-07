export interface Point {
  x: number;
  y: number;
}

export interface TiltState {
  rx: number;
  ry: number;
}

const DEG = Math.PI / 180;

export function hasTilt(shot: {
  tilt?: TiltState;
  device?: unknown;
}): boolean {
  if (!shot.tilt || shot.device) return false;
  return Math.abs(shot.tilt.rx) > 0.01 || Math.abs(shot.tilt.ry) > 0.01;
}

/** Projects the four corners of a w×h card rotated in 3D (Z, X, Y) around its center. */
export function projectQuad(
  w: number,
  h: number,
  rotation: number,
  tiltX: number,
  tiltY: number,
): [Point, Point, Point, Point] {
  const cx = w / 2;
  const cy = h / 2;
  const distance = Math.max(w, h) * 2.6;
  const rz = rotation * DEG;
  const rx = tiltX * DEG;
  const ry = tiltY * DEG;
  const cosR = Math.cos(rz);
  const sinR = Math.sin(rz);
  const cosX = Math.cos(rx);
  const sinX = Math.sin(rx);
  const cosY = Math.cos(ry);
  const sinY = Math.sin(ry);

  const corners: Array<[number, number]> = [
    [-cx, -cy],
    [cx, -cy],
    [cx, cy],
    [-cx, cy],
  ];

  return corners.map(([x, y]) => {
    const y1 = y * cosX;
    const z1 = y * sinX;
    const x2 = x * cosY + z1 * sinY;
    const z2 = -x * sinY + z1 * cosY;
    const x3 = x2 * cosR - y1 * sinR;
    const y3 = x2 * sinR + y1 * cosR;
    const denom = Math.max(distance * 0.2, distance - z2);
    const scale = distance / denom;
    return { x: cx + x3 * scale, y: cy + y3 * scale };
  }) as [Point, Point, Point, Point];
}

export interface TiltedCard {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TiltRenderOptions {
  image?: CanvasImageSource;
  width: number;
  height: number;
  rotation: number;
  tiltX: number;
  tiltY: number;
  radius: number;
  shadow: { enabled: boolean; blur: number; opacity: number; offsetY: number; offsetX?: number };
}

function lerp(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export interface TiltedCardRenderer {
  render(source: CanvasImageSource): TiltedCard;
}

/**
 * Pre-allocates the texture/warp canvases for one card geometry so an animated
 * source (video) can be re-warped cheaply on every frame.
 */
export function createTiltedCardRenderer(
  options: Omit<TiltRenderOptions, "image">,
): TiltedCardRenderer {
  const { width: w, height: h, rotation, tiltX, tiltY, radius, shadow } = options;
  const density = Math.min(3, Math.max(1.4, 3072 / Math.max(w, h)));
  const quad = projectQuad(w, h, rotation, tiltX, tiltY);
  const xs = quad.map((p) => p.x);
  const ys = quad.map((p) => p.y);
  const shadowOffsetX = shadow.enabled ? (shadow.offsetX ?? 0) : 0;
  const shadowOffsetY = shadow.enabled ? shadow.offsetY : 0;
  const pad = shadow.enabled
    ? Math.max(18, shadow.blur * 2 + Math.max(Math.abs(shadowOffsetX), Math.abs(shadowOffsetY)))
    : 14;
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  const maxX = Math.max(...xs) + pad;
  const maxY = Math.max(...ys) + pad;
  const cw = maxX - minX;
  const ch = maxY - minY;

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(cw * density));
  canvas.height = Math.max(1, Math.ceil(ch * density));
  const ctx = canvas.getContext("2d");

  const texW = Math.max(1, Math.ceil(w * density));
  const texH = Math.max(1, Math.ceil(h * density));
  const texture = document.createElement("canvas");
  texture.width = texW;
  texture.height = texH;
  const tctx = texture.getContext("2d");

  const q = quad.map((p) => ({ x: (p.x - minX) * density, y: (p.y - minY) * density }));
  const warp = document.createElement("canvas");
  warp.width = canvas.width;
  warp.height = canvas.height;
  const wctx = warp.getContext("2d");

  const silhouette = document.createElement("canvas");
  silhouette.width = canvas.width;
  silhouette.height = canvas.height;
  const sctx = silhouette.getContext("2d");

  const render = (source: CanvasImageSource): TiltedCard => {
    if (!ctx || !tctx || !wctx) return { canvas, x: minX, y: minY, width: cw, height: ch };
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    tctx.clearRect(0, 0, texW, texH);
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = "high";
    tctx.save();
    tctx.beginPath();
    tctx.roundRect(0, 0, texW, texH, Math.max(0, radius * density));
    tctx.clip();
    tctx.drawImage(source, 0, 0, texW, texH);
    tctx.restore();

    wctx.clearRect(0, 0, canvas.width, canvas.height);
    wctx.imageSmoothingEnabled = true;
    wctx.imageSmoothingQuality = "high";

    const strips = 128;
    const overlap = Math.max(0.75, texH * 0.002);
    for (let i = 0; i < strips; i += 1) {
      const t0 = i / strips;
      const t1 = (i + 1) / strips;
      const leftTop = lerp(q[0], q[3], t0);
      const leftBottom = lerp(q[0], q[3], t1);
      const rightTop = lerp(q[1], q[2], t0);
      const sy0 = t0 * texH;
      const sy1 = t1 * texH;
      const drawStart = Math.max(0, sy0 - overlap);
      const drawEnd = Math.min(texH, sy1 + overlap);
      const drawHeight = drawEnd - drawStart;
      if (drawHeight <= 0) continue;

      const a = (rightTop.x - leftTop.x) / texW;
      const b = (rightTop.y - leftTop.y) / texW;
      const c = (leftBottom.x - leftTop.x) / (sy1 - sy0 || 1);
      const d = (leftBottom.y - leftTop.y) / (sy1 - sy0 || 1);
      const e = leftTop.x - c * sy0;
      const f = leftTop.y - d * sy0;
      wctx.save();
      wctx.transform(a, b, c, d, e, f);
      wctx.drawImage(texture, 0, drawStart, texW, drawHeight, 0, drawStart, texW, drawHeight);
      wctx.restore();
    }

    if (sctx) {
      sctx.clearRect(0, 0, silhouette.width, silhouette.height);
      sctx.save();
      sctx.beginPath();
      sctx.moveTo(q[0].x, q[0].y);
      for (let i = 1; i < 4; i += 1) sctx.lineTo(q[i].x, q[i].y);
      sctx.closePath();
      sctx.clip();
      sctx.drawImage(warp, 0, 0);
      sctx.restore();

      if (shadow.enabled) {
        ctx.save();
        ctx.shadowColor = `rgba(0,0,0,${Math.min(0.85, shadow.opacity * 2)})`;
        ctx.shadowBlur = shadow.blur * density;
        ctx.shadowOffsetX = shadowOffsetX * density;
        ctx.shadowOffsetY = shadowOffsetY * density;
        ctx.drawImage(silhouette, 0, 0);
        ctx.restore();
      }
      ctx.drawImage(silhouette, 0, 0);
    }

    return { canvas, x: minX, y: minY, width: cw, height: ch };
  };

  return { render };
}

export function renderTiltedCard(options: TiltRenderOptions): TiltedCard {
  const { image, ...rest } = options;
  const card = createTiltedCardRenderer(rest).render(image ?? document.createElement("canvas"));
  return card;
}

const tiltedVideoRefreshers = new Map<string, () => void>();

/** Lets the export pipeline re-warp animated (video) cards before drawing a frame. */
export function registerTiltedVideoRefresher(id: string, refresh: () => void): () => void {
  tiltedVideoRefreshers.set(id, refresh);
  return () => {
    if (tiltedVideoRefreshers.get(id) === refresh) tiltedVideoRefreshers.delete(id);
  };
}

export function refreshTiltedVideos(): void {
  for (const refresh of tiltedVideoRefreshers.values()) refresh();
}
