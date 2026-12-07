import type {
  AnimSnapshot,
  Annotation,
  AnnotationAnimValues,
  BackdropAnimValues,
  Background,
  EasingId,
  KeyframeEasing,
  Scene,
  SceneTimeline,
  Shot,
  ShotAnimValues,
  TimelineKeyframe,
} from "./scene/types";
import { GRADIENT_PRESETS, DEFAULT_BACKDROP } from "./scene/defaults";
import { MESH_PRESETS } from "@/lib/mesh";
import { parseHex, toHex } from "./palette";

export const EASING_OPTIONS: Array<{ id: EasingId; label: string }> = [
  { id: "linear", label: "Linear" },
  { id: "easeIn", label: "In" },
  { id: "easeOut", label: "Out" },
  { id: "smooth", label: "Smooth" },
  { id: "back", label: "Back" },
];

export function easeValue(easing: EasingId | undefined, u: number): number {
  const t = Math.min(1, Math.max(0, u));
  switch (easing) {
    case "linear":
      return t;
    case "easeIn":
      return t * t * t;
    case "easeOut":
      return 1 - Math.pow(1 - t, 3);
    case "back": {
      const c = 1.4;
      const c3 = c + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
    }
    case "smooth":
    default:
      return t * t * (3 - 2 * t);
  }
}

export function captureShotValues(shot: Shot): ShotAnimValues {
  return {
    x: shot.x,
    y: shot.y,
    zoom: shot.zoom ?? 1,
    rotation: shot.rotation ?? 0,
    radius: shot.radius,
    tiltX: shot.tilt?.rx ?? 0,
    tiltY: shot.tilt?.ry ?? 0,
    shadowBlur: shot.shadow.blur,
    shadowOffsetX: shot.shadow.offsetX ?? 0,
    shadowOffsetY: shot.shadow.offsetY,
    shadowOpacity: shot.shadow.opacity,
    opacity: shot.opacity ?? 1,
  };
}

export function captureAnnotationValues(annotation: Annotation): AnnotationAnimValues {
  const values: AnnotationAnimValues = {
    x: annotation.x,
    y: annotation.y,
    rotation: annotation.rotation ?? 0,
    tiltX: annotation.tilt?.rx ?? 0,
    tiltY: annotation.tilt?.ry ?? 0,
    opacity: annotation.opacity ?? 1,
  };
  if ("width" in annotation) values.width = annotation.width;
  if ("height" in annotation) values.height = annotation.height;
  if ("fontSize" in annotation) values.fontSize = annotation.fontSize;
  if ("strokeWidth" in annotation) values.strokeWidth = annotation.strokeWidth;
  if (annotation.type === "redaction") values.strength = annotation.strength;
  return values;
}

/** Background colours as RGB channels, so sparse keyframes can carry them. */
function backgroundChannels(background: Background): Partial<BackdropAnimValues> {
  const channels: Partial<BackdropAnimValues> = { bgType: background.type };
  const setFrom = (hex: string) => {
    const [r, g, b] = parseHex(hex);
    channels.bgFromR = r;
    channels.bgFromG = g;
    channels.bgFromB = b;
  };
  const setTo = (hex: string) => {
    const [r, g, b] = parseHex(hex);
    channels.bgToR = r;
    channels.bgToG = g;
    channels.bgToB = b;
  };
  if (background.type === "gradient") {
    setFrom(background.from);
    setTo(background.to);
    channels.bgAngle = background.angle;
  } else if (background.type === "solid") {
    setFrom(background.color);
    setTo(background.color);
  } else if (background.type === "mesh") {
    const colors =
      background.colors ??
      MESH_PRESETS.find((preset) => preset.id === background.preset)?.colors ??
      MESH_PRESETS[0].colors;
    const keys = [
      ["bgMesh1R", "bgMesh1G", "bgMesh1B"],
      ["bgMesh2R", "bgMesh2G", "bgMesh2B"],
      ["bgMesh3R", "bgMesh3G", "bgMesh3B"],
    ] as const;
    colors.forEach((hex, index) => {
      const [r, g, b] = parseHex(hex);
      const [kr, kg, kb] = keys[index];
      channels[kr] = r;
      channels[kg] = g;
      channels[kb] = b;
    });
  } else if (background.type === "image") {
    channels.bgSrc = background.src;
  }
  return channels;
}

export function captureBackdropValues(scene: Scene): BackdropAnimValues {
  const backdrop = { ...DEFAULT_BACKDROP, ...(scene.backdrop ?? {}) };
  const [patternR, patternG, patternB] = parseHex(backdrop.patternColor);
  const [overlayR, overlayG, overlayB] = parseHex(backdrop.overlayColor);
  return {
    pattern: backdrop.pattern,
    patternR,
    patternG,
    patternB,
    overlayR,
    overlayG,
    overlayB,
    shadowOverlayId: backdrop.shadowOverlayId,
    shadowOverlayOpacity: backdrop.shadowOverlayOpacity,
    shadowOverlayMode: backdrop.shadowOverlayMode,
    parallax: backdrop.parallax,
    vignette: backdrop.vignette,
    blur: backdrop.blur,
    saturation: backdrop.saturation,
    opacity: backdrop.opacity,
    patternOpacity: backdrop.patternOpacity,
    patternScale: backdrop.patternScale,
    overlayOpacity: backdrop.overlayOpacity,
    noise: scene.artboard.noise,
    artboardRadius: scene.artboard.radius,
    ...backgroundChannels(scene.artboard.background),
  };
}

export type TimelineTrack =
  | { kind: "shot" | "annotation"; id: string }
  | { kind: "backdrop"; id: null };

export function snapshotTracks(scene: Scene, tracks: TimelineTrack[]): AnimSnapshot {
  const state: AnimSnapshot = { shots: {} };
  for (const track of tracks) {
    if (track.kind === "backdrop") {
      state.backdrop = captureBackdropValues(scene);
    } else if (track.kind === "shot") {
      const shot = scene.shots.find((item) => item.id === track.id);
      if (shot) state.shots[shot.id] = captureShotValues(shot);
    } else {
      const annotation = scene.annotations.find((item) => item.id === track.id);
      if (annotation) {
        state.annotations ??= {};
        state.annotations[annotation.id] = captureAnnotationValues(annotation);
      }
    }
  }
  return state;
}

export function snapshotScene(scene: Scene): AnimSnapshot {
  const shots: Record<string, ShotAnimValues> = {};
  for (const shot of scene.shots) shots[shot.id] = captureShotValues(shot);
  const annotations: Record<string, AnnotationAnimValues> = {};
  for (const annotation of scene.annotations) {
    annotations[annotation.id] = captureAnnotationValues(annotation);
  }
  return { shots, annotations, backdrop: captureBackdropValues(scene) };
}

export type ChannelKind = "shot" | "annotation" | "backdrop";

/** `kind:id:prop` for objects, `kind:prop` for the backdrop. */
export function channelKey(kind: ChannelKind, id: string | null, prop: string): string {
  return id === null ? `${kind}:${prop}` : `${kind}:${id}:${prop}`;
}

export function channelEasing(
  out: KeyframeEasing | undefined,
  channel: string,
  fallback: EasingId | undefined,
): EasingId | undefined {
  return out?.channels?.[channel] ?? out?.easing ?? fallback;
}

export interface TimelineChannelSegment {
  key: string;
  prop: string;
  from: number;
  to: number;
  startTime: number;
  endTime: number;
  easing: EasingId;
  inheritedEasing: EasingId;
  override?: EasingId;
}

export function getTimelineChannelSegments(
  timeline: SceneTimeline | undefined,
  time: number,
  base: AnimSnapshot,
  kind: ChannelKind,
  id: string | null,
): TimelineChannelSegment[] {
  const valuesOf = (state: AnimSnapshot): object | undefined =>
    kind === "backdrop"
      ? state.backdrop
      : kind === "shot"
        ? state.shots[id!]
        : state.annotations?.[id!];
  const props = Object.keys(valuesOf(base) ?? {});
  const frames = [...(timeline?.keyframes ?? [])].sort((a, b) => a.t - b.t);
  return props.flatMap((prop) => {
    const samples = frames.flatMap((frame) => {
      const value = (valuesOf(frame.state) as Record<string, number> | undefined)?.[prop];
      return typeof value === "number" ? [{ frame, value }] : [];
    });
    if (samples.length < 2) return [];
    let index = samples.findIndex(
      (sample, i) => time >= sample.frame.t && time < (samples[i + 1]?.frame.t ?? -Infinity),
    );
    // At a channel's final key, inspect the transition that arrives there.
    if (index < 0 && time === samples[samples.length - 1].frame.t) index = samples.length - 2;
    if (index < 0) return [];
    const start = samples[index];
    const end = samples[index + 1];
    if (start.value === end.value) return [];
    const key = channelKey(kind, id, prop);
    const inheritedEasing = start.frame.out?.easing ?? timeline?.easing ?? "smooth";
    return [{
      key,
      prop,
      from: start.value,
      to: end.value,
      startTime: start.frame.t,
      endTime: end.frame.t,
      easing: channelEasing(start.frame.out, key, timeline?.easing) ?? "smooth",
      inheritedEasing,
      override: start.frame.out?.channels?.[key],
    }];
  });
}

interface AnimSample<T> {
  t: number;
  value: T;
  out?: KeyframeEasing;
}

/**
 * Interpolates each channel between its own neighboring samples, so channels
 * without a key at this time keep following their own keys instead of being
 * frozen by another element's keyframe.
 */
function sampleSparse<T extends object>(
  samples: AnimSample<T>[],
  time: number,
  fallback: T,
  easing: EasingId | undefined,
  prefix: string,
): T {
  const output = { ...fallback } as Record<string, unknown>;
  if (!samples.length) return output as T;

  for (const key of Object.keys(output)) {
    const channelSamples: Array<{ t: number; value: number; out?: KeyframeEasing }> = [];
    for (const sample of samples) {
      const value = (sample.value as Record<string, unknown>)[key];
      if (typeof value === "number") {
        channelSamples.push({ t: sample.t, value, out: sample.out });
      }
    }
    if (!channelSamples.length) continue;
    const head = channelSamples[0];
    if (time <= head.t) {
      output[key] = head.value;
      continue;
    }
    const tail = channelSamples[channelSamples.length - 1];
    if (time >= tail.t) {
      output[key] = tail.value;
      continue;
    }
    for (let i = 0; i < channelSamples.length - 1; i += 1) {
      const a = channelSamples[i];
      const b = channelSamples[i + 1];
      if (time >= a.t && time <= b.t) {
        const span = b.t - a.t || 1;
        const u = easeValue(channelEasing(a.out, `${prefix}${key}`, easing), (time - a.t) / span);
        output[key] = a.value + (b.value - a.value) * u;
        break;
      }
    }
  }
  return output as T;
}

const DISCRETE_BACKDROP_DEFAULTS = {
  pattern: DEFAULT_BACKDROP.pattern,
  shadowOverlayId: DEFAULT_BACKDROP.shadowOverlayId,
  shadowOverlayMode: DEFAULT_BACKDROP.shadowOverlayMode,
  parallax: DEFAULT_BACKDROP.parallax,
  bgType: "gradient" as Background["type"],
  bgSrc: "",
};

/** Keyframe-only channels that never belong on the live backdrop settings object. */
const BACKGROUND_CHANNEL_KEYS = new Set([
  "bgType",
  "bgSrc",
  "bgAngle",
  "bgFromR",
  "bgFromG",
  "bgFromB",
  "bgToR",
  "bgToG",
  "bgToB",
  "bgMesh1R",
  "bgMesh1G",
  "bgMesh1B",
  "bgMesh2R",
  "bgMesh2G",
  "bgMesh2B",
  "bgMesh3R",
  "bgMesh3G",
  "bgMesh3B",
]);

function sampleDiscreteBackdrop(
  samples: AnimSample<BackdropAnimValues>[],
  time: number,
  fallback: BackdropAnimValues,
): Pick<BackdropAnimValues, keyof typeof DISCRETE_BACKDROP_DEFAULTS> {
  const output: Record<string, string | boolean> = {};
  for (const key of Object.keys(DISCRETE_BACKDROP_DEFAULTS) as Array<keyof typeof DISCRETE_BACKDROP_DEFAULTS>) {
    const defaultValue = DISCRETE_BACKDROP_DEFAULTS[key];
    const authored = samples.filter((sample) => typeof sample.value[key] === typeof defaultValue);
    if (!authored.length) {
      output[key] = fallback[key] ?? defaultValue;
      continue;
    }
    // An older initial snapshot must not inherit a newly authored discrete value from the live scene.
    let value = samples[0]?.value[key] ?? defaultValue;
    for (const sample of authored) {
      if (sample.t > time) break;
      value = sample.value[key]!;
    }
    output[key] = value;
  }
  return output;
}

function lerpValues(
  a: ShotAnimValues,
  b: ShotAnimValues,
  resolve: (prop: string) => number,
): ShotAnimValues {
  const mix = (prop: keyof ShotAnimValues) => {
    const u = resolve(prop);
    // Keyframes saved before opacity was animatable had no value; they were fully opaque.
    const from = a[prop] ?? (prop === "opacity" ? 1 : 0);
    const to = b[prop] ?? (prop === "opacity" ? 1 : 0);
    return from + (to - from) * u;
  };
  return {
    x: mix("x"),
    y: mix("y"),
    zoom: mix("zoom"),
    rotation: mix("rotation"),
    radius: mix("radius"),
    tiltX: mix("tiltX"),
    tiltY: mix("tiltY"),
    shadowBlur: mix("shadowBlur"),
    shadowOffsetX: mix("shadowOffsetX"),
    shadowOffsetY: mix("shadowOffsetY"),
    shadowOpacity: mix("shadowOpacity"),
    opacity: mix("opacity"),
  };
}

export function sampleTimelineSnapshot(
  timeline: SceneTimeline | undefined,
  progress: number,
  base: AnimSnapshot,
): AnimSnapshot {
  const keyframes = [...(timeline?.keyframes ?? [])].sort((a, b) => a.t - b.t);
  if (!keyframes.length) return base;
  const duration = timeline?.duration ?? 5;
  const time = Math.max(0, Math.min(1, progress)) * duration;
  const easing = timeline?.easing;

  const shots: Record<string, ShotAnimValues> = {};
  for (const id of Object.keys(base.shots)) {
    shots[id] = sampleSparse(
      keyframes.flatMap((keyframe) =>
        keyframe.state.shots[id]
          ? [{ t: keyframe.t, value: keyframe.state.shots[id], out: keyframe.out }]
          : [],
      ),
      time,
      base.shots[id],
      easing,
      channelKey("shot", id, ""),
    );
  }

  const baseAnnotations = base.annotations ?? {};
  const annotations: Record<string, AnnotationAnimValues> = {};
  for (const id of Object.keys(baseAnnotations)) {
    annotations[id] = sampleSparse(
      keyframes.flatMap((keyframe) =>
        keyframe.state.annotations?.[id]
          ? [{ t: keyframe.t, value: keyframe.state.annotations[id], out: keyframe.out }]
          : [],
      ),
      time,
      baseAnnotations[id],
      easing,
      channelKey("annotation", id, ""),
    );
  }

  const backdropBase: BackdropAnimValues =
    base.backdrop ?? {
      vignette: DEFAULT_BACKDROP.vignette,
      blur: DEFAULT_BACKDROP.blur,
      saturation: DEFAULT_BACKDROP.saturation,
      opacity: DEFAULT_BACKDROP.opacity,
      patternOpacity: DEFAULT_BACKDROP.patternOpacity,
      patternScale: DEFAULT_BACKDROP.patternScale,
      overlayOpacity: DEFAULT_BACKDROP.overlayOpacity,
      noise: 0,
      artboardRadius: 0,
    };
  const backdropSamples = keyframes.flatMap((keyframe) =>
    keyframe.state.backdrop
      ? [{ t: keyframe.t, value: keyframe.state.backdrop, out: keyframe.out }]
      : [],
  );
  const backdrop = {
    ...sampleSparse(backdropSamples, time, backdropBase, easing, channelKey("backdrop", null, "")),
    ...sampleDiscreteBackdrop(backdropSamples, time, backdropBase),
  };

  return { shots, annotations, backdrop };
}

/** Rightmost authored content (video length, keyframes, timing), the timeline floor. */
export function minimumTimelineDuration(scene: Scene): number {
  let longest = 0;
  const consider = (seconds: number | undefined) => {
    if (typeof seconds === "number" && Number.isFinite(seconds) && seconds > longest) {
      longest = seconds;
    }
  };
  for (const shot of scene.shots) {
    consider(shot.video?.duration);
    consider(shot.timing?.out);
  }
  for (const annotation of scene.annotations) {
    consider(annotation.timing?.out);
  }
  for (const keyframe of scene.timeline?.keyframes ?? []) {
    consider(keyframe.t);
  }
  return Math.max(1, Math.ceil(longest * 100) / 100);
}

/** Grows the timeline so its duration covers every imported video. */
export function extendTimelineForMaterials(scene: Scene): void {
  const floor = minimumTimelineDuration(scene);
  const current = scene.timeline?.duration ?? 5;
  if (floor <= current) return;
  const base = scene.timeline ?? {
    duration: floor,
    loop: true,
    easing: "smooth" as const,
    keyframes: [],
  };
  scene.timeline = { ...base, duration: floor };
}

function rgb(
  r: number | undefined,
  g: number | undefined,
  b: number | undefined,
): [number, number, number] | null {
  return typeof r === "number" && typeof g === "number" && typeof b === "number"
    ? [r, g, b]
    : null;
}

function meshColorsFromValues(values: BackdropAnimValues): [string, string, string] | null {
  const first = rgb(values.bgMesh1R, values.bgMesh1G, values.bgMesh1B);
  const second = rgb(values.bgMesh2R, values.bgMesh2G, values.bgMesh2B);
  const third = rgb(values.bgMesh3R, values.bgMesh3G, values.bgMesh3B);
  return first && second && third
    ? [toHex(first), toHex(second), toHex(third)]
    : null;
}

function applyBackgroundChannels(background: Background, values: BackdropAnimValues): Background {
  const type = values.bgType ?? background.type;
  const fromRgb = rgb(values.bgFromR, values.bgFromG, values.bgFromB);
  const toRgb = rgb(values.bgToR, values.bgToG, values.bgToB);
  const liveGradient = background.type === "gradient" ? background : null;
  const liveSolid = background.type === "solid" ? background : null;
  const liveMesh = background.type === "mesh" ? background : null;

  if (type === "gradient") {
    const fallback = GRADIENT_PRESETS[0];
    return {
      type: "gradient",
      from: fromRgb ? toHex(fromRgb) : (liveGradient?.from ?? fallback.from),
      to: toRgb ? toHex(toRgb) : (liveGradient?.to ?? fallback.to),
      angle: values.bgAngle ?? liveGradient?.angle ?? fallback.angle,
    };
  }
  if (type === "solid") {
    return {
      type: "solid",
      color: fromRgb ? toHex(fromRgb) : (liveSolid?.color ?? "#f4f4f5"),
    };
  }
  if (type === "mesh") {
    return {
      type: "mesh",
      preset: liveMesh?.preset ?? MESH_PRESETS[0].id,
      colors: meshColorsFromValues(values) ?? liveMesh?.colors ?? MESH_PRESETS[0].colors,
    };
  }
  if (type === "image") {
    return {
      type: "image",
      src: values.bgSrc || (background.type === "image" ? background.src : ""),
    };
  }
  return { type: "none" };
}

/** Applies an interpolated snapshot onto a cloned scene for rendering. */
export function applySnapshotToScene(base: Scene, snapshot: AnimSnapshot): Scene {
  const next = structuredClone(base);
  for (const shot of next.shots) {
    const values = snapshot.shots[shot.id];
    if (!values) continue;
    shot.x = values.x;
    shot.y = values.y;
    shot.zoom = values.zoom;
    shot.rotation = values.rotation;
    shot.radius = values.radius;
    shot.tilt =
      Math.abs(values.tiltX) > 0.01 || Math.abs(values.tiltY) > 0.01
        ? { rx: values.tiltX, ry: values.tiltY }
        : undefined;
    shot.shadow = {
      ...shot.shadow,
      blur: values.shadowBlur,
      offsetX: values.shadowOffsetX,
      offsetY: values.shadowOffsetY,
      opacity: values.shadowOpacity,
    };
    shot.opacity = values.opacity ?? 1;
  }
  for (const annotation of next.annotations) {
    const values = snapshot.annotations?.[annotation.id];
    if (!values) continue;
    annotation.x = values.x;
    annotation.y = values.y;
    annotation.rotation = values.rotation;
    if (values.tiltX !== undefined || values.tiltY !== undefined) {
      const rx = values.tiltX ?? 0;
      const ry = values.tiltY ?? 0;
      annotation.tilt = Math.abs(rx) > 0.01 || Math.abs(ry) > 0.01 ? { rx, ry } : undefined;
    }
    if ("width" in annotation && values.width !== undefined) annotation.width = values.width;
    if ("height" in annotation && values.height !== undefined) annotation.height = values.height;
    if ("fontSize" in annotation && values.fontSize !== undefined) {
      annotation.fontSize = values.fontSize;
    }
    if ("strokeWidth" in annotation && values.strokeWidth !== undefined) {
      annotation.strokeWidth = values.strokeWidth;
    }
    if (annotation.type === "redaction" && values.strength !== undefined) {
      annotation.strength = values.strength;
    }
    annotation.opacity = values.opacity ?? 1;
  }
  if (snapshot.backdrop) {
    const {
      noise,
      artboardRadius,
      patternR,
      patternG,
      patternB,
      overlayR,
      overlayG,
      overlayB,
      ...rest
    } = snapshot.backdrop;
    const backdrop = Object.fromEntries(
      Object.entries(rest).filter(([key]) => !BACKGROUND_CHANNEL_KEYS.has(key)),
    );
    const patternColor = rgb(patternR, patternG, patternB);
    const overlayColor = rgb(overlayR, overlayG, overlayB);
    next.backdrop = {
      ...DEFAULT_BACKDROP,
      ...(next.backdrop ?? {}),
      ...backdrop,
      ...(patternColor ? { patternColor: toHex(patternColor) } : {}),
      ...(overlayColor ? { overlayColor: toHex(overlayColor) } : {}),
    };
    next.artboard = { ...next.artboard, noise, radius: artboardRadius };
    next.artboard.background = applyBackgroundChannels(
      next.artboard.background,
      snapshot.backdrop,
    );
  }
  return next;
}

function mergeSnapshot(previous: AnimSnapshot, patch: AnimSnapshot): AnimSnapshot {
  const shots: Record<string, ShotAnimValues> = { ...previous.shots };
  for (const [id, values] of Object.entries(patch.shots)) {
    shots[id] = { ...(shots[id] ?? {}), ...values } as ShotAnimValues;
  }
  const annotations: Record<string, AnnotationAnimValues> = {
    ...(previous.annotations ?? {}),
  };
  for (const [id, values] of Object.entries(patch.annotations ?? {})) {
    annotations[id] = { ...(annotations[id] ?? {}), ...values } as AnnotationAnimValues;
  }
  const backdrop =
    previous.backdrop || patch.backdrop
      ? ({ ...(previous.backdrop ?? {}), ...(patch.backdrop ?? {}) } as BackdropAnimValues)
      : undefined;
  const merged: AnimSnapshot = { shots, annotations };
  if (backdrop) merged.backdrop = backdrop;
  return merged;
}

function channelPatch<T extends object>(previous: T | undefined, next: T): T | null {
  const patch: Record<string, number | string | boolean> = {};
  let changed = false;
  for (const [key, value] of Object.entries(next)) {
    if (typeof value !== "number" && typeof value !== "string" && typeof value !== "boolean") continue;
    const before = previous ? (previous as Record<string, unknown>)[key] : undefined;
    if (before !== value) {
      patch[key] = value;
      changed = true;
    }
  }
  return changed ? (patch as unknown as T) : null;
}

/** Keeps only the channels that changed, so keying one element leaves the rest alone. */
export function diffSnapshot(previous: AnimSnapshot, next: AnimSnapshot): AnimSnapshot | null {
  const shots: Record<string, ShotAnimValues> = {};
  const annotations: Record<string, AnnotationAnimValues> = {};
  let changed = false;
  for (const [id, values] of Object.entries(next.shots)) {
    const patch = channelPatch(previous.shots[id], values);
    if (patch) {
      shots[id] = patch;
      changed = true;
    }
  }
  for (const [id, values] of Object.entries(next.annotations ?? {})) {
    const patch = channelPatch(previous.annotations?.[id], values);
    if (patch) {
      annotations[id] = patch;
      changed = true;
    }
  }
  const backdrop = next.backdrop ? channelPatch(previous.backdrop, next.backdrop) : null;
  if (backdrop && next.backdrop) {
    // RGB components share one color key, even when a component stays unchanged.
    for (const channels of [["patternR", "patternG", "patternB"], ["overlayR", "overlayG", "overlayB"]] as const) {
      if (channels.some((key) => backdrop[key] !== undefined)) {
        for (const key of channels) {
          const value = next.backdrop[key];
          if (value !== undefined) backdrop[key] = value;
        }
      }
    }
    changed = true;
  }
  if (!changed) return null;
  return { shots, annotations, ...(backdrop ? { backdrop } : {}) };
}

export function keyframeHasElement(
  keyframe: TimelineKeyframe,
  kind: "shot" | "annotation",
  id: string,
): boolean {
  return kind === "shot"
    ? Boolean(keyframe.state.shots[id])
    : Boolean(keyframe.state.annotations?.[id]);
}

export function upsertTimelineKeyframe(
  keyframes: TimelineKeyframe[],
  t: number,
  state: AnimSnapshot,
  out?: KeyframeEasing,
): TimelineKeyframe[] {
  const rounded = Math.round(t * 100) / 100;
  const existing = keyframes.find((item) => Math.abs(item.t - rounded) <= 0.06);
  const rest = keyframes.filter((item) => Math.abs(item.t - rounded) > 0.06);
  const next: TimelineKeyframe = {
    t: rounded,
    state: existing ? mergeSnapshot(existing.state, state) : state,
  };
  const keep = out ?? existing?.out;
  if (keep) next.out = keep;
  return [...rest, next].sort((a, b) => a.t - b.t);
}

export function findTrackKeyframeAt(
  keyframes: TimelineKeyframe[],
  t: number,
  kind: "shot" | "annotation" | "backdrop",
  id: string | null,
): TimelineKeyframe | undefined {
  return keyframes.find(
    (keyframe) =>
      Math.round(keyframe.t * 100) === Math.round(t * 100) &&
      (kind === "backdrop"
        ? Boolean(keyframe.state.backdrop)
        : id !== null && keyframeHasElement(keyframe, kind, id)),
  );
}

export function removeTrackKeyframeAt(
  keyframes: TimelineKeyframe[],
  t: number,
  kind: "shot" | "annotation" | "backdrop",
  id: string | null,
): TimelineKeyframe[] {
  const target = findTrackKeyframeAt(keyframes, t, kind, id);
  if (!target) return keyframes;
  const state = { ...target.state };
  if (kind === "backdrop") {
    delete state.backdrop;
  } else if (kind === "shot" && id !== null) {
    state.shots = { ...state.shots };
    delete state.shots[id];
  } else if (kind === "annotation" && id !== null) {
    state.annotations = { ...state.annotations };
    delete state.annotations[id];
  }
  const empty =
    !Object.keys(state.shots).length &&
    !Object.keys(state.annotations ?? {}).length &&
    !state.backdrop;
  return keyframes.flatMap((keyframe) =>
    keyframe !== target ? [keyframe] : empty ? [] : [{ ...keyframe, state }],
  );
}

/** Moves a whole keyframe, merging into an existing frame when the target overlaps it. */
export function moveTimelineKeyframe(
  keyframes: TimelineKeyframe[],
  from: number,
  to: number,
): TimelineKeyframe[] {
  const rounded = Math.round(to * 100) / 100;
  const moved = keyframes.find((item) => Math.abs(item.t - from) <= 0.001);
  if (!moved) return keyframes;
  if (Math.abs(moved.t - rounded) <= 0.06) return keyframes;
  const rest = keyframes.filter((item) => item !== moved);
  return upsertTimelineKeyframe(rest, rounded, moved.state, moved.out);
}

interface LegacyShotKeyframe {
  t: number;
  x: number;
  y: number;
  zoom: number;
  rotation: number;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  shadowOpacity?: number;
}

interface LegacyTimeline {
  duration: number;
  loop: boolean;
  easing?: EasingId;
  keyframes: Array<Record<string, unknown>>;
  tracks?: Array<{ shotId: string; keyframes: LegacyShotKeyframe[] }>;
}

function sampleLegacyTrack(
  track: { keyframes: LegacyShotKeyframe[] } | undefined,
  time: number,
  base: ShotAnimValues,
): ShotAnimValues {
  if (!track || !track.keyframes.length) return base;
  const frames = [...track.keyframes].sort((a, b) => a.t - b.t);
  const resolve = (frame: LegacyShotKeyframe): ShotAnimValues => ({
    x: frame.x,
    y: frame.y,
    zoom: frame.zoom,
    rotation: frame.rotation,
    radius: base.radius,
    tiltX: base.tiltX,
    tiltY: base.tiltY,
    shadowBlur: frame.shadowBlur ?? base.shadowBlur,
    shadowOffsetX: frame.shadowOffsetX ?? base.shadowOffsetX,
    shadowOffsetY: frame.shadowOffsetY ?? base.shadowOffsetY,
    shadowOpacity: frame.shadowOpacity ?? base.shadowOpacity,
    opacity: base.opacity ?? 1,
  });
  if (time <= frames[0].t) return resolve(frames[0]);
  const last = frames[frames.length - 1];
  if (time >= last.t) return resolve(last);
  for (let i = 0; i < frames.length - 1; i += 1) {
    const a = frames[i];
    const b = frames[i + 1];
    if (time >= a.t && time <= b.t) {
      const u = (time - a.t) / (b.t - a.t || 1);
      return lerpValues(resolve(a), resolve(b), () => u);
    }
  }
  return resolve(last);
}

/** Upgrades the older composition/track timeline format into snapshot keyframes. */
export function normalizeTimeline(scene: Scene): void {
  const timeline = scene.timeline as unknown as LegacyTimeline | undefined;
  if (!timeline) return;
  const keyframes = timeline.keyframes ?? [];
  const isSnapshotFormat =
    keyframes.length > 0 && !("zoom" in keyframes[0]) && "state" in keyframes[0];
  if (isSnapshotFormat) return;

  const legacyFrames: Array<Record<string, unknown>> = keyframes;
  const times = new Set<number>();
  for (const frame of legacyFrames) times.add(Number(frame.t) || 0);
  for (const track of timeline.tracks ?? []) {
    for (const frame of track.keyframes) times.add(frame.t);
  }
  const sortedTimes = [...times].sort((a, b) => a - b);
  const migrated: TimelineKeyframe[] = sortedTimes.map((t) => {
    const shots: Record<string, ShotAnimValues> = {};
    for (const shot of scene.shots) {
      const base = captureShotValues(shot);
      const track = timeline.tracks?.find((item) => item.shotId === shot.id);
      shots[shot.id] = sampleLegacyTrack(track, t, base);
    }
    return { t, state: { shots } };
  });
  const next: SceneTimeline = {
    duration: timeline.duration ?? 5,
    loop: timeline.loop ?? true,
    easing: timeline.easing ?? "smooth",
    keyframes: migrated,
  };
  scene.timeline = next;
}
