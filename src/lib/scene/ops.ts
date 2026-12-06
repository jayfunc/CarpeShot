import type { Annotation, Scene, Shot } from "./types";
import { clamp, uid } from "@/lib/utils";
import { codeLayout } from "@/lib/code";
import { socialLayout } from "@/lib/social";

export function shotsBBox(shots: Shot[]): { x: number; y: number; width: number; height: number } {
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const s of shots) {
    x1 = Math.min(x1, s.x);
    y1 = Math.min(y1, s.y);
    x2 = Math.max(x2, s.x + s.width);
    y2 = Math.max(y2, s.y + s.height);
  }
  if (!Number.isFinite(x1)) return { x: 0, y: 0, width: 0, height: 0 };
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

/** Scale and center all screenshots inside the artboard's padding area. */
export function fitShots(scene: Scene): void {
  if (!scene.shots.length) return;
  const a = scene.artboard;
  const pad = (Math.min(a.width, a.height) * a.padding) / 100;
  const availW = Math.max(40, a.width - pad * 2);
  const availH = Math.max(40, a.height - pad * 2);
  const box = shotsBBox(scene.shots);
  if (box.width <= 0 || box.height <= 0) return;
  const scale = Math.min(availW / box.width, availH / box.height);
  const offX = (a.width - box.width * scale) / 2;
  const offY = (a.height - box.height * scale) / 2;
  for (const shot of scene.shots) {
    shot.x = Math.round(offX + (shot.x - box.x) * scale);
    shot.y = Math.round(offY + (shot.y - box.y) * scale);
    shot.width = Math.max(24, Math.round(shot.width * scale));
    shot.height = Math.max(24, Math.round(shot.height * scale));
  }
}

export function resizeArtboard(scene: Scene, width: number, height: number): void {
  scene.artboard.width = Math.round(clamp(width, 64, 8192));
  scene.artboard.height = Math.round(clamp(height, 64, 8192));
  fitShots(scene);
}

export function addShot(
  scene: Scene,
  src: string,
  natural: { width: number; height: number },
  name: string,
): Shot {
  const a = scene.artboard;
  const scale = Math.min((a.width * 0.72) / natural.width, (a.height * 0.72) / natural.height, 1);
  const width = Math.max(40, Math.round(natural.width * scale));
  const height = Math.max(40, Math.round(natural.height * scale));
  const cascade = (scene.shots.length % 5) * 24;
  const shot: Shot = {
    id: uid(),
    src,
    name,
    x: Math.round((a.width - width) / 2) + cascade,
    y: Math.round((a.height - height) / 2) + cascade,
    width,
    height,
    radius: 12,
    frame: "none",
    shadow: { enabled: true, blur: 42, opacity: 0.3, offsetY: 18 },
    visible: true,
  };
  scene.shots.push(shot);
  return shot;
}

export function reorderItem<T extends { id: string }>(items: T[], id: string, dir: -1 | 1): void {
  const index = items.findIndex((item) => item.id === id);
  if (index < 0) return;
  const next = index + dir;
  if (next < 0 || next >= items.length) return;
  const [item] = items.splice(index, 1);
  items.splice(next, 0, item);
}

export function annotationBounds(ann: Annotation): { x: number; y: number; width: number; height: number } {
  switch (ann.type) {
    case "text": {
      const lines = Math.max(1, ann.text.split("\n").length);
      return { x: ann.x, y: ann.y, width: ann.width, height: ann.fontSize * 1.3 * lines };
    }
    case "code": {
      const layout = codeLayout(ann);
      return { x: ann.x, y: ann.y, width: ann.width, height: layout.height };
    }
    case "social": {
      const layout = socialLayout(ann);
      return { x: ann.x, y: ann.y, width: ann.width, height: layout.height };
    }
    case "rect":
    case "ellipse":
    case "redaction":
      return { x: ann.x, y: ann.y, width: ann.width, height: ann.height };
    case "arrow":
    case "draw": {
      const xs: number[] = [];
      const ys: number[] = [];
      for (let i = 0; i < ann.points.length; i += 2) {
        xs.push(ann.points[i]);
        ys.push(ann.points[i + 1] ?? 0);
      }
      if (!xs.length) return { x: ann.x, y: ann.y, width: 1, height: 1 };
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      return {
        x: ann.x + minX,
        y: ann.y + minY,
        width: Math.max(1, Math.max(...xs) - minX),
        height: Math.max(1, Math.max(...ys) - minY),
      };
    }
  }
}

export function duplicateAnnotation<T extends { id: string; x: number; y: number }>(node: T): T {
  const copy = structuredClone(node);
  copy.id = uid();
  copy.x += 24;
  copy.y += 24;
  return copy;
}
