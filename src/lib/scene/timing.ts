import type { ElementTiming, EnterExitPreset, Scene } from "./types";
import { orderedLayers } from "./ops";
import { clamp } from "@/lib/utils";

export const DEFAULT_ENTER_DURATION = 0.4;
export const DEFAULT_EXIT_DURATION = 0.4;
export const MIN_TIMING_WINDOW = 0.12;

export const PRESET_OPTIONS: EnterExitPreset[] = ["fade", "rise", "drop", "left", "right"];

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

function presetOffset(
  preset: EnterExitPreset,
  artboard: { width: number; height: number },
): { dx: number; dy: number } {
  const x = artboard.width * 0.06;
  const y = artboard.height * 0.05;
  switch (preset) {
    case "rise":
      return { dx: 0, dy: y };
    case "drop":
      return { dx: 0, dy: -y };
    case "left":
      return { dx: -x, dy: 0 };
    case "right":
      return { dx: x, dy: 0 };
    default:
      return { dx: 0, dy: 0 };
  }
}

export interface TimingFrame {
  hidden: boolean;
  opacity: number;
  dx: number;
  dy: number;
}

export function evaluateTiming(
  timing: ElementTiming | undefined,
  time: number,
  artboard: { width: number; height: number },
): TimingFrame {
  if (!timing) return { hidden: false, opacity: 1, dx: 0, dy: 0 };
  const start = Math.min(timing.in, timing.out);
  const end = Math.max(timing.in, timing.out);
  if (time < start || time >= end) return { hidden: true, opacity: 0, dx: 0, dy: 0 };

  const span = end - start;
  const enterDuration = timing.enter ? Math.min(timing.enterDuration ?? DEFAULT_ENTER_DURATION, span) : 0;
  const exitDuration = timing.exit ? Math.min(timing.exitDuration ?? DEFAULT_EXIT_DURATION, span) : 0;
  const enterProgress =
    timing.enter && enterDuration > 0 ? smooth(clamp((time - start) / enterDuration, 0, 1)) : 1;
  const exitProgress =
    timing.exit && exitDuration > 0 ? smooth(clamp((end - time) / exitDuration, 0, 1)) : 1;

  const enterOffset = timing.enter ? presetOffset(timing.enter, artboard) : { dx: 0, dy: 0 };
  const exitOffset = timing.exit ? presetOffset(timing.exit, artboard) : { dx: 0, dy: 0 };
  const opacity = enterProgress * exitProgress;
  if (opacity <= 0.002) return { hidden: true, opacity: 0, dx: 0, dy: 0 };

  return {
    hidden: false,
    opacity,
    dx: enterOffset.dx * (1 - enterProgress) + exitOffset.dx * (1 - exitProgress),
    dy: enterOffset.dy * (1 - enterProgress) + exitOffset.dy * (1 - exitProgress),
  };
}

/** Mutates a cloned scene so elements outside their timing window are hidden or offset. */
export function applyElementTiming(scene: Scene, time: number): Scene {
  for (const shot of scene.shots) {
    const frame = evaluateTiming(shot.timing, time, scene.artboard);
    if (frame.hidden) {
      shot.visible = false;
      continue;
    }
    shot.x += frame.dx;
    shot.y += frame.dy;
    shot.opacity = (shot.opacity ?? 1) * frame.opacity;
  }
  for (const node of scene.annotations) {
    const frame = evaluateTiming(node.timing, time, scene.artboard);
    if (frame.hidden) {
      node.visible = false;
      continue;
    }
    node.x += frame.dx;
    node.y += frame.dy;
    node.opacity = (node.opacity ?? 1) * frame.opacity;
  }
  return scene;
}

export function hasElementTiming(scene: Scene): boolean {
  return scene.shots.some((shot) => shot.timing) || scene.annotations.some((node) => node.timing);
}

/** Clamps a timing window to the timeline and drops no-op full-window timings. */
export function normalizeTiming(
  timing: ElementTiming,
  duration: number,
): ElementTiming | undefined {
  const inT = clamp(round2(Math.min(timing.in, timing.out)), 0, Math.max(0, duration - MIN_TIMING_WINDOW));
  const outT = clamp(round2(Math.max(timing.in, timing.out)), inT + MIN_TIMING_WINDOW, duration);
  const enter = timing.enter;
  const exit = timing.exit;
  if (inT <= 0.001 && outT >= duration - 0.001 && !enter && !exit) return undefined;
  return {
    in: inT,
    out: outT,
    ...(enter ? { enter } : {}),
    ...(exit ? { exit } : {}),
    ...(timing.enterDuration !== undefined ? { enterDuration: timing.enterDuration } : {}),
    ...(timing.exitDuration !== undefined ? { exitDuration: timing.exitDuration } : {}),
  };
}

/** Reveals every annotation one after another with a fade-in. */
export function applyStaggerTiming(scene: Scene): void {
  const duration = scene.timeline?.duration ?? 5;
  const ids = orderedLayers(scene)
    .filter((layer) => layer.kind === "annotation")
    .map((layer) => layer.id);
  if (ids.length < 2) return;
  const step = Math.min(0.35, (duration * 0.6) / (ids.length - 1));
  ids.forEach((id, index) => {
    const node = scene.annotations.find((item) => item.id === id);
    if (!node) return;
    node.timing = { in: round2(index * step), out: duration, enter: "fade" };
  });
}
