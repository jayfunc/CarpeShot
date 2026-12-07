import type { Scene } from "./types";
import { annotationBounds } from "./ops";

export type SnapAxis = "x" | "y";

export interface SnapGuide {
  axis: SnapAxis;
  position: number;
}

export interface SnapAdjustment {
  x: number;
  y: number;
  guides: SnapGuide[];
}

interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

function collectTargets(scene: Scene, excludeId: string) {
  const xs: number[] = [0, scene.artboard.width / 2, scene.artboard.width];
  const ys: number[] = [0, scene.artboard.height / 2, scene.artboard.height];
  for (const shot of scene.shots) {
    if (shot.id === excludeId || shot.visible === false) continue;
    xs.push(shot.x, shot.x + shot.width / 2, shot.x + shot.width);
    ys.push(shot.y, shot.y + shot.height / 2, shot.y + shot.height);
  }
  for (const node of scene.annotations) {
    if (node.id === excludeId || node.visible === false) continue;
    const bounds = annotationBounds(node);
    xs.push(bounds.x, bounds.x + bounds.width / 2, bounds.x + bounds.width);
    ys.push(bounds.y, bounds.y + bounds.height / 2, bounds.y + bounds.height);
  }
  return { xs, ys };
}

function snapAxis(
  anchors: number[],
  targets: number[],
  threshold: number,
): { delta: number; lines: number[] } | null {
  let delta = 0;
  let best = Infinity;
  for (const target of targets) {
    for (const anchor of anchors) {
      const offset = target - anchor;
      const distance = Math.abs(offset);
      if (distance > threshold || distance >= best) continue;
      best = distance;
      delta = offset;
    }
  }
  if (!Number.isFinite(best)) return null;
  const moved = anchors.map((anchor) => anchor + delta);
  const lines = targets.filter((target) =>
    moved.some((anchor) => Math.abs(anchor - target) < 0.01),
  );
  return { delta, lines: [...new Set(lines)] };
}

/** Snaps a dragged element to other layers' edges/centers and the artboard. */
export function computeSnap(
  scene: Scene,
  id: string,
  x: number,
  y: number,
  threshold: number,
): SnapAdjustment {
  const shot = scene.shots.find((item) => item.id === id);
  const node = shot ? undefined : scene.annotations.find((item) => item.id === id);
  if (!shot && !node) return { x, y, guides: [] };

  const bounds: Bounds = shot
    ? { x, y, width: shot.width, height: shot.height }
    : annotationBounds({ ...node!, x, y });
  const { xs, ys } = collectTargets(scene, id);

  const horizontal = snapAxis(
    [bounds.x, bounds.x + bounds.width / 2, bounds.x + bounds.width],
    xs,
    threshold,
  );
  const vertical = snapAxis(
    [bounds.y, bounds.y + bounds.height / 2, bounds.y + bounds.height],
    ys,
    threshold,
  );

  return {
    x: x + (horizontal?.delta ?? 0),
    y: y + (vertical?.delta ?? 0),
    guides: [
      ...(horizontal?.lines.map((position) => ({ axis: "x" as const, position })) ?? []),
      ...(vertical?.lines.map((position) => ({ axis: "y" as const, position })) ?? []),
    ],
  };
}
