"use client";

import type { RefObject } from "react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import {
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  Film,
  Frame,
  Layers,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { CanvasHandle } from "./CanvasStage";
import { getLastHistoryJumpAt, useEditor } from "@/lib/store";
import { useI18n } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n";
import {
  EASING_OPTIONS,
  diffSnapshot,
  easeValue,
  findTrackKeyframeAt,
  getTimelineChannelSegments,
  keyframeHasElement,
  minimumTimelineDuration,
  moveTimelineKeyframe,
  removeTrackKeyframeAt,
  snapshotScene,
  snapshotTracks,
  upsertTimelineKeyframe,
  type TimelineTrack,
} from "@/lib/timeline";
import {
  applyStaggerTiming,
  normalizeTiming,
} from "@/lib/scene/timing";
import { orderedLayers } from "@/lib/scene/ops";
import { layerLabel } from "@/lib/scene/labels";
import type {
  EasingId,
  ElementTiming,
  KeyframeEasing,
  TimelineKeyframe,
} from "@/lib/scene/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Btn, IconBtn, Modal, Segmented } from "@/components/ui";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { clamp, cn, isTypingTarget } from "@/lib/utils";
import { Input } from "@/components/ui/input";

/** Playhead and keyframes share the same hundredths grid, so they never drift apart. */
function roundTime(seconds: number): number {
  return Math.round(seconds * 100) / 100;
}

function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds * 100 + 1e-6));
  const minutes = Math.floor(total / 6000);
  const secs = Math.floor((total % 6000) / 100);
  const hundredths = total % 100;
  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(hundredths).padStart(2, "0")}`;
}

/** Reads `mm:ss.cc`, plain seconds, or a digit-only timecode from the field. */
function parseDurationInput(text: string): number | null {
  const value = text.trim();
  if (!value) return null;
  if (value.includes(":")) {
    const parts = value.split(":");
    if (parts.length !== 2) return null;
    const minutes = Number(parts[0]);
    const seconds = Number(parts[1]);
    if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) return null;
    return minutes * 60 + seconds;
  }
  if (/^\d+$/.test(value)) {
    // Digit-only input is read like a timecode: `700` = 7.00s, `000700` = 00:07.00.
    if (value.length <= 2) return Number(value);
    if (value.length <= 4) return Number(value) / 100;
    const padded = value.padStart(6, "0").slice(-6);
    return (
      Number(padded.slice(0, 2)) * 60 +
      Number(padded.slice(2, 4)) +
      Number(padded.slice(4)) / 100
    );
  }
  const seconds = Number(value);
  return Number.isFinite(seconds) ? seconds : null;
}

const PERCENT_CHANNELS = new Set([
  "zoom", "opacity", "shadowOpacity", "vignette", "saturation",
  "patternOpacity", "overlayOpacity", "shadowOverlayOpacity", "noise",
]);
const ANGLE_CHANNELS = new Set(["rotation", "tiltX", "tiltY", "bgAngle"]);
const PIXEL_CHANNELS = new Set([
  "x", "y", "radius", "shadowBlur", "shadowOffsetX", "shadowOffsetY",
  "width", "height", "fontSize", "strokeWidth", "blur", "artboardRadius", "patternScale",
]);

function formatChannelValue(prop: string, value: number): string {
  const percent = PERCENT_CHANNELS.has(prop);
  const number = Number((percent ? value * 100 : value).toFixed(2));
  const suffix = percent ? "%" : ANGLE_CHANNELS.has(prop) ? "°" : PIXEL_CHANNELS.has(prop) ? " px" : "";
  return `${number}${suffix}`;
}

const EASING_PATHS = Object.fromEntries(EASING_OPTIONS.map(({ id }) => [
  id,
  Array.from({ length: 41 }, (_, index) => {
    const u = index / 40;
    return `${index ? "L" : "M"}${4 + 56 * u},${32 - 24 * easeValue(id, u)}`;
  }).join(" "),
]));

function EasingCurve({ easing }: { easing: EasingId }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 40" className="h-8 w-12 shrink-0 text-primary" fill="none">
      <path d="M4 4V32H60 M4 8H60" stroke="currentColor" strokeOpacity="0.15" />
      <path d={EASING_PATHS[easing]} stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      <circle cx="4" cy="32" r="2" fill="currentColor" />
      <circle cx="60" cy="8" r="2" fill="currentColor" />
    </svg>
  );
}

const CHANNEL_LABELS: Record<string, MessageKey> = {
  x: "timeline.ch.x",
  y: "timeline.ch.y",
  zoom: "timeline.ch.zoom",
  opacity: "timeline.ch.opacity",
  rotation: "timeline.ch.rotation",
  radius: "timeline.ch.radius",
  tiltX: "timeline.ch.tiltX",
  tiltY: "timeline.ch.tiltY",
  shadowBlur: "timeline.ch.shadowBlur",
  shadowOffsetX: "timeline.ch.shadowOffsetX",
  shadowOffsetY: "timeline.ch.shadowOffsetY",
  shadowOpacity: "timeline.ch.shadowOpacity",
  width: "timeline.ch.width",
  height: "timeline.ch.height",
  fontSize: "timeline.ch.fontSize",
  strokeWidth: "timeline.ch.strokeWidth",
  strength: "timeline.ch.strength",
  vignette: "panel.vignette",
  blur: "panel.blur",
  saturation: "panel.saturation",
  patternOpacity: "panel.patternOpacity",
  patternScale: "panel.patternScale",
  overlayOpacity: "panel.overlayOpacity",
  noise: "panel.noise",
  artboardRadius: "timeline.ch.artboardRadius",
  bgFromR: "timeline.ch.bgFromR",
  bgFromG: "timeline.ch.bgFromG",
  bgFromB: "timeline.ch.bgFromB",
  bgToR: "timeline.ch.bgToR",
  bgToG: "timeline.ch.bgToG",
  bgToB: "timeline.ch.bgToB",
  bgAngle: "timeline.ch.bgAngle",
  bgMesh1R: "timeline.ch.bgMesh1R",
  bgMesh1G: "timeline.ch.bgMesh1G",
  bgMesh1B: "timeline.ch.bgMesh1B",
  bgMesh2R: "timeline.ch.bgMesh2R",
  bgMesh2G: "timeline.ch.bgMesh2G",
  bgMesh2B: "timeline.ch.bgMesh2B",
  bgMesh3R: "timeline.ch.bgMesh3R",
  bgMesh3G: "timeline.ch.bgMesh3G",
  bgMesh3B: "timeline.ch.bgMesh3B",
  patternR: "timeline.ch.patternR",
  patternG: "timeline.ch.patternG",
  patternB: "timeline.ch.patternB",
  overlayR: "timeline.ch.overlayR",
  overlayG: "timeline.ch.overlayG",
  overlayB: "timeline.ch.overlayB",
  shadowOverlayOpacity: "panel.shadowOverlayOpacity",
};

/** Keyframes that hold an entry for this element; drives per-layer diamonds. */
function elementKeyTimes(
  keyframes: TimelineKeyframe[],
  kind: "shot" | "annotation",
  id: string,
): number[] {
  return keyframes
    .filter((keyframe) =>
      kind === "shot" ? keyframe.state.shots[id] : keyframe.state.annotations?.[id],
    )
    .map((keyframe) => keyframe.t);
}

interface TrackDrag {
  id: string;
  kind: "shot" | "annotation";
  mode: "move" | "in" | "out";
  startAt: number;
  startIn: number;
  startOut: number;
}

export function TimelineBar({ canvasRef }: { canvasRef: RefObject<CanvasHandle | null> }) {
  const { t } = useI18n();
  const scene = useEditor((s) => s.scene);
  const update = useEditor((s) => s.update);
  const selectedId = useEditor((s) => s.selectedId);
  const selectedKind = useEditor((s) => s.selectedKind);
  const select = useEditor((s) => s.select);
  const beginGesture = useEditor((s) => s.beginGesture);
  const endGesture = useEditor((s) => s.endGesture);
  const timeline = scene.timeline;
  const duration = timeline?.duration ?? 5;
  const keyframes = timeline?.keyframes ?? [];
  const signature = JSON.stringify(keyframes);

  const [open, setOpen] = useState(true);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const autoKey = useEditor((s) => s.autoKey);
  const setAutoKey = useEditor((s) => s.setAutoKey);
  const [thumbs, setThumbs] = useState<Array<{ t: number; data: string }>>([]);
  const [laneWidth, setLaneWidth] = useState(0);
  const [pendingInsert, setPendingInsert] = useState<{
    time: number;
    tracks: TimelineTrack[];
  } | null>(null);
  const [pendingOverwrite, setPendingOverwrite] = useState<
    | { time: number; source: "current"; tracks: TimelineTrack[] }
    | { time: number; source: "clipboard" }
    | null
  >(null);
  const [hasCopiedKeyframe, setHasCopiedKeyframe] = useState(false);
  const [ready, setReady] = useState(false);
  const [keyDragPreview, setKeyDragPreview] = useState<{ from: number; to: number } | null>(null);

  const thumbsRef = useRef(thumbs);
  const thumbsKeyRef = useRef<string | null>(null);
  const copiedKeyframeRef = useRef<TimelineKeyframe | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const lanesRef = useRef<HTMLDivElement>(null);
  const trackDragRef = useRef<TrackDrag | null>(null);
  const scrubRef = useRef(false);
  const keyDragRef = useRef<{
    from: number;
    startX: number;
    moved: boolean;
    to: number;
    snapped: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const activeRef = useRef(false);
  const durationRef = useRef(duration);

  const autoKeyRef = useRef(autoKey);
  const timeRef = useRef(time);
  const openRef = useRef(open);
  const playingRef = useRef(playing);

  useEffect(() => {
    autoKeyRef.current = autoKey;
  }, [autoKey]);
  useEffect(() => {
    timeRef.current = time;
  }, [time]);
  useEffect(() => {
    thumbsRef.current = thumbs;
  }, [thumbs]);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);
  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  // Tracks whether the last interaction happened inside the timeline and keeps keyboard
  // focus there, so arrows/Delete act on the playhead instead of the selected element.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      const inside = Boolean(
        root && event.target instanceof Node && root.contains(event.target),
      );
      activeRef.current = inside;
      if (inside) root?.focus({ preventScroll: true });
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => window.removeEventListener("pointerdown", onPointerDown, true);
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  // Auto-key writes only the channels that changed, so elements stay independent.
  useEffect(() => {
    let previous = snapshotScene(useEditor.getState().scene);
    return useEditor.subscribe((state) => {
      const next = snapshotScene(state.scene);
      const patch = diffSnapshot(previous, next);
      previous = next;
      if (!patch) return;
      const latest = useEditor.getState();
      if (!latest.scene.timeline) {
        // Without a timeline the playhead preview is a live mirror of the scene;
        // re-sample it so edits stay visible instead of pinning the mount state.
        if (latest.previewSnapshot) {
          const total = durationRef.current;
          canvasRef.current?.previewTimeline(
            total > 0 ? (latest.previewTime ?? 0) / total : 0,
          );
        }
        return;
      }
      if (!autoKeyRef.current) return;
      if (Date.now() - getLastHistoryJumpAt() < 400) return;
      const at = Math.round(timeRef.current * 100) / 100;
      useEditor.getState().update(
        (s) => {
          if (!s.timeline) return;
          s.timeline.keyframes = upsertTimelineKeyframe(s.timeline.keyframes, at, patch);
        },
        { history: false },
      );
      if (latest.previewSnapshot) {
        const total = latest.scene.timeline?.duration ?? 5;
        canvasRef.current?.previewTimeline(total > 0 ? at / total : 0);
      }
    });
  }, [canvasRef]);

  const progress = duration > 0 ? Math.min(1, time / duration) : 0;
  const keyPos = (t: number) =>
    keyDragPreview && Math.abs(t - keyDragPreview.from) <= 0.001 ? keyDragPreview.to : t;

  // The canvas mirrors the playhead, so element in/out windows apply while paused too.
  const syncPreview = useCallback(() => {
    const total = durationRef.current;
    canvasRef.current?.previewTimeline(total > 0 ? timeRef.current / total : 0);
  }, [canvasRef]);

  useEffect(() => {
    if (!ready || !open) return;
    canvasRef.current?.previewTimeline(progress);
  }, [progress, signature, ready, open, canvasRef]);

  const timeAtClientX = useCallback(
    (clientX: number) => {
      const lane = lanesRef.current;
      if (!lane) return 0;
      const rect = lane.getBoundingClientRect();
      if (rect.width <= 0) return 0;
      return clamp(((clientX - rect.left) / rect.width) * duration, 0, duration);
    },
    [duration],
  );

  const patchTiming = useCallback(
    (id: string, kind: "shot" | "annotation", patch: Partial<ElementTiming>) => {
      update(
        (s) => {
          const node =
            kind === "shot"
              ? s.shots.find((item) => item.id === id)
              : s.annotations.find((item) => item.id === id);
          if (!node) return;
          const base: ElementTiming = node.timing ?? { in: 0, out: duration };
          node.timing = normalizeTiming({ ...base, ...patch }, duration);
        },
        { history: false },
      );
    },
    [duration, update],
  );

  const startTrackDrag = (
    event: ReactPointerEvent<HTMLDivElement>,
    id: string,
    kind: "shot" | "annotation",
    mode: TrackDrag["mode"],
    inPoint: number,
    outPoint: number,
  ) => {
    event.stopPropagation();
    event.preventDefault();
    select(id, kind);
    beginGesture();
    trackDragRef.current = {
      id,
      kind,
      mode,
      startAt: timeAtClientX(event.clientX),
      startIn: inPoint,
      startOut: outPoint,
    };
  };

  const startKeyDrag = (
    event: ReactPointerEvent<HTMLButtonElement>,
    from: number,
    id: string | null = null,
    kind: "shot" | "annotation" | null = null,
  ) => {
    event.stopPropagation();
    event.preventDefault();
    select(id, kind);
    suppressClickRef.current = false;
    keyDragRef.current = { from, startX: event.clientX, moved: false, to: from, snapped: false };
  };

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const keyDrag = keyDragRef.current;
      if (keyDrag) {
        if (!keyDrag.moved && Math.abs(event.clientX - keyDrag.startX) < 3) return;
        keyDrag.moved = true;
        suppressClickRef.current = true;
        const raw = timeAtClientX(event.clientX);
        const rect = lanesRef.current?.getBoundingClientRect();
        const snapRange = rect && rect.width > 0 ? (8 / rect.width) * duration : 0;
        const playhead = roundTime(timeRef.current);
        keyDrag.snapped = snapRange > 0 && Math.abs(raw - playhead) <= snapRange;
        keyDrag.to = roundTime(keyDrag.snapped ? playhead : raw);
        setKeyDragPreview({ from: keyDrag.from, to: keyDrag.to });
        return;
      }
      const drag = trackDragRef.current;
      if (drag) {
        const delta = timeAtClientX(event.clientX) - drag.startAt;
        if (drag.mode === "move") {
          const length = drag.startOut - drag.startIn;
          const nextIn = clamp(drag.startIn + delta, 0, Math.max(0, duration - length));
          patchTiming(drag.id, drag.kind, { in: nextIn, out: nextIn + length });
        } else if (drag.mode === "in") {
          patchTiming(drag.id, drag.kind, {
            in: clamp(drag.startIn + delta, 0, drag.startOut - 0.1),
          });
        } else {
          patchTiming(drag.id, drag.kind, {
            out: clamp(drag.startOut + delta, drag.startIn + 0.1, duration),
          });
        }
        return;
      }
      if (scrubRef.current) setTime(roundTime(timeAtClientX(event.clientX)));
    };
    const onUp = () => {
      const keyDrag = keyDragRef.current;
      if (keyDrag) {
        keyDragRef.current = null;
        setKeyDragPreview(null);
        if (keyDrag.moved && Math.abs(keyDrag.to - keyDrag.from) > 0.06) {
          update((s) => {
            if (!s.timeline) return;
            s.timeline.keyframes = moveTimelineKeyframe(
              s.timeline.keyframes,
              keyDrag.from,
              keyDrag.to,
            );
          });
          // Snapping means "put it on the playhead"; keep both on the same time.
          if (keyDrag.snapped) setTime(keyDrag.to);
        } else {
          setTime(keyDrag.from);
        }
      }
      if (trackDragRef.current) {
        trackDragRef.current = null;
        endGesture();
      }
      scrubRef.current = false;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [duration, endGesture, patchTiming, timeAtClientX, update]);

  const trackLayers = useMemo(() => [...orderedLayers(scene)].reverse(), [scene]);
  const keyframeTracks: Array<TimelineTrack & { label: string }> = [
    { kind: "backdrop", id: null, label: t("timeline.canvas") },
    ...trackLayers.map((layer) => ({
      kind: layer.kind,
      id: layer.id,
      label: layerLabel(layer, t),
    })),
  ];
  const laneSpan = duration > 0 ? duration : 1;

  // The preview strip reuses the lane's pixel geometry, so track its width.
  useEffect(() => {
    if (!open) return;
    const lane = lanesRef.current;
    if (!lane) return;
    const update = () => setLaneWidth(lane.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(lane);
    return () => observer.disconnect();
  }, [open]);

  const THUMB_MIN_WIDTH = 48;
  const THUMB_MAX_WIDTH = 96;
  const THUMB_GAP = 8;
  const thumbLayout = useMemo(() => {
    if (!laneWidth || !thumbs.length) {
      return { width: THUMB_MAX_WIDTH, items: [] as Array<{ t: number; data: string; center: number }> };
    }
    const sorted = [...thumbs].sort((a, b) => a.t - b.t);
    const rawCenter = (t: number) => (t / laneSpan) * laneWidth;
    let minSpacing = Infinity;
    for (let i = 1; i < sorted.length; i += 1) {
      minSpacing = Math.min(minSpacing, rawCenter(sorted[i].t) - rawCenter(sorted[i - 1].t));
    }
    // Shrink the previews to keep every keyframe visible; only drop overlapping
    // ones once they hit the minimum width.
    const width = Number.isFinite(minSpacing)
      ? Math.max(THUMB_MIN_WIDTH, Math.min(THUMB_MAX_WIDTH, minSpacing - THUMB_GAP))
      : THUMB_MAX_WIDTH;
    const half = width / 2;
    const entries = sorted.map((thumb) => ({
      ...thumb,
      center: Math.min(rawCenter(thumb.t), laneWidth - half),
    }));
    const minDistance = width + THUMB_GAP;
    const keep = entries.map(() => false);
    let seed = 0;
    // Prefer keeping the frames around the playhead while paused; during playback
    // keep the subset fixed so previews do not reshuffle under the user.
    if (!playing) {
      let nearest = Infinity;
      entries.forEach((item, index) => {
        const distance = Math.abs(item.t - time);
        if (distance < nearest) {
          nearest = distance;
          seed = index;
        }
      });
    }
    keep[seed] = true;
    let last = entries[seed].center;
    for (let i = seed + 1; i < entries.length; i += 1) {
      if (entries[i].center - last >= minDistance) {
        keep[i] = true;
        last = entries[i].center;
      }
    }
    last = entries[seed].center;
    for (let i = seed - 1; i >= 0; i -= 1) {
      if (last - entries[i].center >= minDistance) {
        keep[i] = true;
        last = entries[i].center;
      }
    }
    return { width, items: entries.filter((_, index) => keep[index]) };
  }, [thumbs, laneWidth, laneSpan, time, playing]);

  useEffect(
    () => () => {
      canvasRef.current?.stopPreview();
    },
    [canvasRef],
  );

  useEffect(() => {
    if (!playing || !open) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const delta = Math.min(0.12, (now - last) / 1000);
      last = now;
      setTime((current) => {
        const next = current + delta;
        if (next >= duration) {
          if (timeline?.loop === false) {
            setPlaying(false);
            return duration;
          }
          return next % duration;
        }
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration, timeline?.loop, open]);

  const timingSignature = useMemo(
    () =>
      JSON.stringify([
        scene.shots.map((shot) => shot.timing ?? null),
        scene.annotations.map((node) => node.timing ?? null),
      ]),
    [scene.shots, scene.annotations],
  );

  useEffect(() => {
    if (!ready || !open) return;
    const canvas = canvasRef.current;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          if (!canvas || !keyframes.length) {
            setThumbs([]);
            return;
          }
          const existing = new Map(
            (thumbsKeyRef.current === timingSignature ? thumbsRef.current : []).map((item) => [
              item.t.toFixed(2),
              item.data,
            ]),
          );
          const items: Array<{ t: number; data: string }> = [];
          for (const keyframe of [...keyframes].sort((a, b) => a.t - b.t).slice(0, 10)) {
            if (cancelled) return;
            const t = Math.round(keyframe.t * 100) / 100;
            const current = Math.round(timeRef.current * 100) / 100;
            const cached = existing.get(t.toFixed(2));
            if (cached && t !== current) {
              items.push({ t, data: cached });
              continue;
            }
            // Always sample the frame: the live canvas may not have the playhead
            // preview applied yet, and grabbing it would bake in the wrong state.
            const data = await canvas.captureThumbnail(duration ? t / duration : 0, 132);
            if (cancelled) return;
            items.push({ t, data });
          }
          thumbsKeyRef.current = timingSignature;
          setThumbs(items);
        } finally {
          // Thumbnail capture borrows the shared preview; always return it to the playhead.
          syncPreview();
        }
      })();
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, timingSignature, ready, open, duration, canvasRef]);

  const commitKeyframe = (at: number, tracks: TimelineTrack[]) => {
    const state = snapshotTracks(useEditor.getState().scene, tracks);
    update((s) => {
      const base = s.timeline ?? {
        duration: 5,
        loop: true,
        easing: "smooth" as const,
        keyframes: [],
      };
      s.timeline = {
        ...base,
        keyframes: upsertTimelineKeyframe(base.keyframes, at, state),
      };
    });
  };

  const applyDuration = (next: number): number => {
    const floor = Math.max(1, minimumTimelineDuration(useEditor.getState().scene));
    const requested = Math.round(next * 100) / 100;
    const value = clamp(requested, floor, 60);
    if (requested < floor) toast(t("timeline.durationTooShort", { seconds: floor }));
    setTime((current) => Math.min(current, value));
    update((s) => {
      const base = s.timeline ?? {
        duration: value,
        loop: true,
        easing: "smooth" as const,
        keyframes: [],
      };
      s.timeline = { ...base, duration: value };
    });
    return value;
  };

  const insertKeyframe = (at: number, tracks: TimelineTrack[]) => {
    if (!tracks.length) return;
    const frame = (useEditor.getState().scene.timeline?.keyframes ?? []).find(
      (keyframe) => Math.abs(keyframe.t - at) <= 0.06,
    );
    const replaces = frame && tracks.some((track) =>
      track.kind === "backdrop"
        ? Boolean(frame.state.backdrop)
        : keyframeHasElement(frame, track.kind, track.id),
    );
    if (replaces) {
      setPendingOverwrite({ time: at, source: "current", tracks });
      return;
    }
    commitKeyframe(at, tracks);
  };

  const addKeyframe = () => {
    const at = roundTime(timeRef.current);
    setPlaying(false);
    if (keyframeTracks.length > 1) {
      const { selectedId: id, selectedKind: kind } = useEditor.getState();
      setPendingInsert({
        time: at,
        tracks: keyframeTracks.filter((track) =>
          track.kind === (kind ?? "backdrop") && track.id === id,
        ),
      });
      return;
    }
    insertKeyframe(at, keyframeTracks);
  };

  const copyKeyframe = (): boolean => {
    const keyframe = keyframes
      .filter((item) => Math.abs(item.t - time) < 0.12)
      .sort((a, b) => Math.abs(a.t - time) - Math.abs(b.t - time))[0];
    if (!keyframe) return false;
    copiedKeyframeRef.current = structuredClone(keyframe);
    setHasCopiedKeyframe(true);
    toast(t("toast.keyframeCopied", { time: formatTime(keyframe.t) }));
    return true;
  };

  const commitPaste = (at: number) => {
    const copied = copiedKeyframeRef.current;
    if (!copied) return;
    const state = structuredClone(copied.state);
    const out = copied.out ? structuredClone(copied.out) : undefined;
    update((s) => {
      const base = s.timeline ?? {
        duration: 5,
        loop: true,
        easing: "smooth" as const,
        keyframes: [],
      };
      s.timeline = {
        ...base,
        keyframes: upsertTimelineKeyframe(base.keyframes, at, state, out),
      };
    });
  };

  const pasteKeyframe = () => {
    if (!copiedKeyframeRef.current) return;
    const at = Math.round(time * 100) / 100;
    const exists = (timeline?.keyframes ?? []).some(
      (keyframe) => Math.abs(keyframe.t - at) <= 0.06,
    );
    if (exists) {
      setPendingOverwrite({ time: at, source: "clipboard" });
      return;
    }
    commitPaste(at);
  };

  const deleteKeyframe = () => {
    const { selectedId: id, selectedKind: kind } = useEditor.getState();
    update((s) => {
      if (!s.timeline) return;
      s.timeline.keyframes = removeTrackKeyframeAt(
        s.timeline.keyframes, timeRef.current, kind ?? "backdrop", id,
      );
    });
  };

  const togglePlayback = () => {
    if (!playing && time >= duration) setTime(0);
    setPlaying((value) => !value);
  };

  const copyKeyframeLatest = useRef(copyKeyframe);
  const pasteKeyframeLatest = useRef(pasteKeyframe);
  const togglePlaybackLatest = useRef(togglePlayback);
  const deleteKeyframeLatest = useRef(deleteKeyframe);
  const addKeyframeLatest = useRef(addKeyframe);

  useEffect(() => {
    copyKeyframeLatest.current = copyKeyframe;
    pasteKeyframeLatest.current = pasteKeyframe;
    togglePlaybackLatest.current = togglePlayback;
    deleteKeyframeLatest.current = deleteKeyframe;
    addKeyframeLatest.current = addKeyframe;
  });

  useEffect(() => {
    const canDeleteAtPlayhead = () => {
      const { scene, selectedId: id, selectedKind: kind } = useEditor.getState();
      const frames = scene.timeline?.keyframes ?? [];
      return Boolean(findTrackKeyframeAt(frames, timeRef.current, kind ?? "backdrop", id));
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      const inTimeline =
        activeRef.current ||
        (rootRef.current !== null && rootRef.current.contains(document.activeElement));
      if (inTimeline && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const target = event.target instanceof Element ? event.target : null;
        if (
          target?.closest(
            '[role="slider"], [role="menu"], [role="menuitem"], [role="dialog"], [role="listbox"], [role="option"]',
          )
        )
          return;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          if (playingRef.current) return;
          const step = event.shiftKey ? 0.5 : 0.05;
          const direction = event.key === "ArrowLeft" ? -1 : 1;
          setTime((current) => {
            // Jump to the next tick on the step grid, so 0.99 lands on 1.00 instead of 1.04.
            const ticks = current / step;
            const onTick = Math.abs(current - Math.round(ticks) * step) < 1e-6;
            const next = onTick
              ? Math.round(ticks) + direction
              : direction > 0
                ? Math.floor(ticks) + 1
                : Math.ceil(ticks) - 1;
            return roundTime(clamp(next * step, 0, durationRef.current));
          });
          return;
        }
        if (event.key === "Delete" || event.key === "Backspace") {
          event.preventDefault();
          if (canDeleteAtPlayhead()) deleteKeyframeLatest.current();
          return;
        }
      }
      if (event.key.toLowerCase() === "k" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const target = event.target instanceof Element ? event.target : null;
        if (
          target?.closest(
            '[role="dialog"], [role="menu"], [role="menuitem"], [role="listbox"], [role="option"]',
          )
        )
          return;
        event.preventDefault();
        addKeyframeLatest.current();
        return;
      }
      if (event.key === " " || event.code === "Space") {
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        const target = event.target instanceof Element ? event.target : null;
        if (
          target?.closest(
            'button, a, [role="menu"], [role="menuitem"], [role="listbox"], [role="option"], [role="dialog"], [role="tab"], [role="tablist"], [role="switch"], [role="checkbox"], [role="radio"]',
          )
        )
          return;
        if (!openRef.current) return;
        event.preventDefault();
        togglePlaybackLatest.current();
        return;
      }
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== "c") return;
      if (copyKeyframeLatest.current()) event.preventDefault();
    };
    const onPaste = (event: ClipboardEvent) => {
      if (isTypingTarget(event.target)) return;
      if (event.clipboardData?.files?.length) return;
      if (!copiedKeyframeRef.current) return;
      event.preventDefault();
      pasteKeyframeLatest.current();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("paste", onPaste);
    };
  }, []);

  const easingKeys: Record<string, MessageKey> = {
    linear: "timeline.linear",
    easeIn: "timeline.easeIn",
    easeOut: "timeline.easeOut",
    smooth: "timeline.smooth",
    back: "timeline.back",
  };

  const nearKeyframe = keyframes.some((keyframe) => Math.abs(keyframe.t - time) < 0.12);
  const selectedKeyframe = findTrackKeyframeAt(keyframes, time, selectedKind ?? "backdrop", selectedId);
  const canDeleteKeyframe = Boolean(selectedKeyframe);

  const sortedKeyframes = useMemo(
    () => [...keyframes].sort((a, b) => a.t - b.t),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signature],
  );

  const segment = useMemo(() => {
    const frames = sortedKeyframes.filter((frame) =>
      selectedKind && selectedId
        ? keyframeHasElement(frame, selectedKind, selectedId)
        : frame.state.backdrop,
    );
    if (frames.length < 2) return null;
    let index = frames.findIndex((frame, i) => time >= frame.t && time < (frames[i + 1]?.t ?? -Infinity));
    if (index < 0 && time === frames[frames.length - 1].t) index = frames.length - 2;
    return index < 0 ? null : { start: frames[index], end: frames[index + 1] };
  }, [sortedKeyframes, time, selectedId, selectedKind]);

  const segmentEasing = segment?.start.out?.easing;
  const selectedLayer = trackLayers.find((layer) => layer.id === selectedId && layer.kind === selectedKind);
  const detailsLabel = selectedLayer ? layerLabel(selectedLayer, t) : t("timeline.canvas");
  const channelRows = useMemo(() => {
    const base = snapshotScene(scene);
    if (scene.artboard.background.type === "solid" && base.backdrop) {
      delete base.backdrop.bgToR;
      delete base.backdrop.bgToG;
      delete base.backdrop.bgToB;
    }
    return getTimelineChannelSegments(timeline, time, base, selectedKind ?? "backdrop", selectedId);
  }, [timeline, time, scene, selectedId, selectedKind]);

  const mutateKeyframeEasing = (at: number, mutator: (out: KeyframeEasing) => void) => {
    update((s) => {
      const keyframe = s.timeline?.keyframes.find((item) => Math.abs(item.t - at) < 0.001);
      if (!keyframe) return;
      const out: KeyframeEasing = { ...(keyframe.out ?? {}) };
      mutator(out);
      const hasChannels = Boolean(out.channels && Object.keys(out.channels).length);
      keyframe.out = out.easing || hasChannels ? out : undefined;
    });
  };

  const applySegmentEasing = (value: "default" | EasingId) => {
    if (!segment) return;
    mutateKeyframeEasing(segment.start.t, (out) => {
      if (value === "default") delete out.easing;
      else out.easing = value;
    });
  };

  const applyChannelEasing = (at: number, channel: string, value: "segment" | EasingId) => {
    mutateKeyframeEasing(at, (out) => {
      const channels = { ...(out.channels ?? {}) };
      if (value === "segment") delete channels[channel];
      else channels[channel] = value;
      if (Object.keys(channels).length) out.channels = channels;
      else delete out.channels;
    });
  };

  const selectKeyframe = (at: number, id: string | null = null, kind: "shot" | "annotation" | null = null) => {
    select(id, kind);
    setTime(at);
    setPlaying(false);
  };

  return (
    <div
      ref={rootRef}
      data-timeline-root
      tabIndex={-1}
      className="shrink-0 border-t border-border/70 bg-card outline-none"
    >
      <div className="flex items-center gap-2 px-3 py-2">
        <Btn
          variant="ghost"
          className="h-7 px-1.5 text-xs"
          onClick={() => setOpen((value) => !value)}
        >
          <Film className="h-3.5 w-3.5" />
          {t("timeline.title")}
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </Btn>
        <IconBtn
          label={playing ? t("timeline.pause") : t("timeline.play")}
          className="h-8 w-8"
          onClick={togglePlayback}
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </IconBtn>
        <span className="w-36 whitespace-nowrap tabular-nums text-xs text-muted-foreground">
          {formatTime(time)} / {formatTime(duration)}
        </span>
        <div className="min-w-0 flex-1">
          <Slider
            value={[time]}
            min={0}
            max={duration}
            step={0.05}
            onValueChange={(values) => setTime(values[0] ?? 0)}
          />
        </div>
        <Btn
          variant="outline"
          className="h-8 shrink-0"
          title={t("timeline.keyframeHint")}
          onClick={addKeyframe}
        >
          <Plus className="h-3.5 w-3.5" />
          {t("timeline.keyframe")}
        </Btn>
        <IconBtn
          label={t("timeline.deleteKeyframe")}
          className="h-8 w-8"
          disabled={!canDeleteKeyframe}
          onClick={deleteKeyframe}
        >
          <Trash2 className="h-4 w-4" />
        </IconBtn>
        <IconBtn
          label={t("timeline.copyKeyframe")}
          className="h-8 w-8"
          disabled={!nearKeyframe}
          onClick={() => copyKeyframe()}
        >
          <Copy className="h-4 w-4" />
        </IconBtn>
        <IconBtn
          label={t("timeline.pasteKeyframe")}
          className="h-8 w-8"
          disabled={!hasCopiedKeyframe}
          onClick={pasteKeyframe}
        >
          <ClipboardPaste className="h-4 w-4" />
        </IconBtn>
        <IconBtn
          label={timeline?.loop === false ? t("timeline.enableLoop") : t("timeline.disableLoop")}
          className={cn("h-8 w-8", timeline?.loop === false ? "text-muted-foreground/70" : "text-primary")}
          onClick={() =>
            update((s) => {
              const base = s.timeline ?? {
                duration: 5,
                loop: true,
                easing: "smooth" as const,
                keyframes: [],
              };
              s.timeline = { ...base, loop: base.loop === false };
            })
          }
        >
          {timeline?.loop === false ? (
            <Repeat1 className="h-4 w-4" />
          ) : (
            <Repeat className="h-4 w-4" />
          )}
        </IconBtn>
        <Btn
          variant="outline"
          className="h-8 shrink-0 text-xs"
          title={t("timeline.staggerHint")}
          disabled={scene.annotations.length < 2}
          onClick={() => update((s) => applyStaggerTiming(s))}
        >
          <Layers className="h-3.5 w-3.5" />
          {t("timeline.stagger")}
        </Btn>
        <Input
          key={duration}
          defaultValue={formatTime(duration)}
          inputMode="decimal"
          aria-label={t("timeline.durationSeconds")}
          className="h-8 w-24 shrink-0 px-2 text-xs tabular-nums"
          onFocus={(event) => event.target.select()}
          onBlur={(event) => {
            const parsed = parseDurationInput(event.target.value);
            if (parsed !== null && parsed > 0) {
              event.target.value = formatTime(applyDuration(parsed));
            } else {
              event.target.value = formatTime(duration);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") (event.target as HTMLInputElement).blur();
          }}
        />
      </div>

      {open ? (
        <div className="space-y-2 px-3 pb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-2">
              <Switch
                checked={autoKey}
                onCheckedChange={setAutoKey}
                aria-label={t("timeline.autoKeyLabel")}
              />
              <span className="text-xs text-muted-foreground">{t("timeline.autoKey")}</span>
            </div>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                {t("timeline.easing")}
              </span>
              <div className="w-64 max-w-full">
                <Segmented
                  columns={5}
                  size="sm"
                  value={timeline?.easing ?? "smooth"}
                  options={EASING_OPTIONS.map((option) => ({
                    value: option.id,
                    label: t(easingKeys[option.id]),
                  }))}
                  onChange={(easing) =>
                    update((s) => {
                      const base = s.timeline ?? {
                        duration: 5,
                        loop: true,
                        easing: "smooth" as const,
                        keyframes: [],
                      };
                      s.timeline = { ...base, easing };
                    })
                  }
                />
              </div>
              <Popover open={detailsOpen} onOpenChange={setDetailsOpen}>
                <PopoverTrigger asChild>
                  <Btn
                    variant="outline"
                    className="h-8 shrink-0 gap-1.5 px-2.5 text-xs data-[state=open]:border-primary data-[state=open]:bg-primary/10 data-[state=open]:text-primary"
                  >
                    {t("timeline.animationDetails")}
                    <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                  </Btn>
                </PopoverTrigger>
                <PopoverContent
                  side="top"
                  align="start"
                  sideOffset={10}
                  aria-label={t("timeline.animationDetails")}
                  className="w-[42rem] max-w-[calc(100vw-1.5rem)] p-0"
                >
                  <div className="max-h-[min(70vh,36rem)] overflow-y-auto p-4">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="min-w-0 truncate text-sm font-medium">{detailsLabel}</h3>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{formatTime(time)}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      {t("timeline.detailsHint")}
                    </p>
                    {channelRows.length ? (
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full min-w-[34rem] text-left text-xs">
                          <thead className="text-[10px] text-muted-foreground">
                            <tr className="border-b border-border/60">
                              <th scope="col" className="pb-2 pr-3 font-medium">{t("timeline.property")}</th>
                              <th scope="col" className="pb-2 pr-3 font-medium">{t("timeline.valueRange")}</th>
                              <th scope="col" className="pb-2 pr-3 font-medium">{t("timeline.channelEasing")}</th>
                              <th scope="col" className="pb-2 font-medium">{t("timeline.timeRange")}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {channelRows.map((row) => (
                              <tr key={row.key} className="border-b border-border/40 last:border-b-0">
                                <th scope="row" className="py-2 pr-3 font-normal">{t(CHANNEL_LABELS[row.prop])}</th>
                                <td className="whitespace-nowrap py-2 pr-3 tabular-nums">
                                  {formatChannelValue(row.prop, row.from)}
                                  <span className="px-1.5 text-muted-foreground">→</span>
                                  {formatChannelValue(row.prop, row.to)}
                                </td>
                                <td className="py-2 pr-3">
                                  <div className="flex items-center gap-1.5">
                                    <EasingCurve easing={row.easing} />
                                    <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                        <button
                                          type="button"
                                          aria-label={t("timeline.propertyEasing", { property: t(CHANNEL_LABELS[row.prop]), easing: t(easingKeys[row.easing]) })}
                                          className={cn(
                                            "flex h-7 min-w-20 items-center justify-between gap-1 rounded-md border border-border bg-card px-2 text-[11px] hover:border-foreground/20 focus-visible:outline-2 focus-visible:outline-primary",
                                            row.override ? "text-primary" : "text-muted-foreground",
                                          )}
                                        >
                                          <span>{t(easingKeys[row.easing])}</span>
                                          <ChevronDown className="h-3 w-3 opacity-60" />
                                        </button>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="end" className="w-48">
                                        <DropdownMenuRadioGroup
                                          value={row.override ?? "segment"}
                                          onValueChange={(value) =>
                                            applyChannelEasing(row.startTime, row.key, value as "segment" | EasingId)
                                          }
                                        >
                                          <DropdownMenuRadioItem value="segment">
                                            {t("timeline.followSegment")} · {t(easingKeys[row.inheritedEasing])}
                                          </DropdownMenuRadioItem>
                                          {EASING_OPTIONS.map((option) => (
                                            <DropdownMenuRadioItem key={option.id} value={option.id}>
                                              {t(easingKeys[option.id])}
                                            </DropdownMenuRadioItem>
                                          ))}
                                        </DropdownMenuRadioGroup>
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  </div>
                                </td>
                                <td className="whitespace-nowrap py-2 text-[11px] tabular-nums text-muted-foreground">
                                  {row.startTime.toFixed(2)} → {row.endTime.toFixed(2)} s
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="py-6 text-center text-xs text-muted-foreground">{t("timeline.noChannelChanges")}</p>
                    )}
                    {segment ? (
                      <div className="mt-3 border-t border-border/60 pt-3">
                        <div className="text-[11px] text-muted-foreground">
                          {t("timeline.easingFrom", { time: formatTime(segment.start.t) })}
                        </div>
                        <div className="mt-2 [&_button]:px-1">
                          <Segmented
                            columns={6}
                            size="sm"
                            value={segmentEasing ?? "default"}
                            options={[
                              { value: "default", label: t("timeline.followDefault") },
                              ...EASING_OPTIONS.map((option) => ({ value: option.id, label: t(easingKeys[option.id]) })),
                            ]}
                            onChange={(value) => applySegmentEasing(value as "default" | EasingId)}
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            <p className="basis-full text-[11px] text-muted-foreground/70">
              {t("timeline.hint")}
            </p>
          </div>

          <div className="overflow-hidden rounded-lg border border-border/60 bg-background/40">
            <div className="flex items-center justify-between border-b border-border/50 px-2 py-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                {t("timeline.tracks")}
              </span>
              <span className="text-[10px] tabular-nums text-muted-foreground/60">
                {formatTime(time)} / {formatTime(duration)}
              </span>
            </div>
            <div className="max-h-44 overflow-x-clip overflow-y-auto py-0.5">
              <div className={cn(
                "relative flex items-center gap-2 border-b border-border/40 px-2 py-1 transition-colors before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:content-['']",
                !selectedKind ? "bg-primary/15 before:bg-primary" : "hover:bg-foreground/5",
              )}>
                <button
                  type="button"
                  aria-pressed={!selectedKind}
                  onClick={() => select(null)}
                  className={cn(
                    "flex w-28 shrink-0 items-center gap-1.5 text-left text-[11px] focus-visible:outline-2 focus-visible:outline-primary",
                    !selectedKind ? "font-semibold text-primary" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Frame className="h-3 w-3 shrink-0" />
                  <span className="truncate">{t("timeline.canvas")}</span>
                </button>
                <div
                  ref={lanesRef}
                  className="relative h-5 min-w-0 flex-1 cursor-pointer touch-none select-none rounded bg-muted/50"
                  onPointerDown={(event) => {
                    select(null);
                    scrubRef.current = true;
                    setTime(roundTime(timeAtClientX(event.clientX)));
                  }}
                >
                  {sortedKeyframes
                    .filter((keyframe) => keyframe.state.backdrop)
                    .map((keyframe) => (
                      <button
                        key={keyframe.t}
                        type="button"
                        aria-label={t("timeline.selectKeyframeAt", { time: formatTime(keyframe.t) })}
                        aria-pressed={!selectedKind && selectedKeyframe?.t === keyframe.t}
                        onPointerDown={(event) => startKeyDrag(event, keyframe.t)}
                        onClick={() => {
                          if (suppressClickRef.current) {
                            suppressClickRef.current = false;
                            return;
                          }
                          selectKeyframe(keyframe.t);
                        }}
                        className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-ew-resize rounded-[1px] bg-muted-foreground/60 after:absolute after:-inset-1.5 after:content-[''] hover:scale-125 hover:bg-primary/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-pressed:z-20 aria-pressed:scale-125 aria-pressed:bg-primary aria-pressed:ring-2 aria-pressed:ring-primary/40 aria-pressed:ring-offset-1 aria-pressed:ring-offset-background"
                        style={{ left: `${(keyPos(keyframe.t) / laneSpan) * 100}%` }}
                      />
                    ))}
                  <div
                    className="pointer-events-none absolute inset-y-0 z-10 w-px bg-primary"
                    style={{ left: `${progress * 100}%` }}
                  />
                </div>
              </div>
              {trackLayers.map((layer) => {
                const timing =
                  layer.kind === "shot" ? layer.shot.timing : layer.annotation.timing;
                const startPoint = clamp(timing?.in ?? 0, 0, duration);
                const endPoint = clamp(timing?.out ?? duration, startPoint, duration);
                const dots = elementKeyTimes(sortedKeyframes, layer.kind, layer.id);
                const active = selectedId === layer.id && selectedKind === layer.kind;
                return (
                  <div
                    key={layer.id}
                    className={cn(
                      "relative flex items-center gap-2 border-b border-border/40 px-2 py-1 transition-colors last:border-b-0 before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:content-['']",
                      active ? "bg-primary/15 before:bg-primary" : "hover:bg-foreground/5",
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => select(layer.id, layer.kind)}
                      className={cn(
                        "flex w-28 shrink-0 items-center gap-1.5 text-left text-[11px] focus-visible:outline-2 focus-visible:outline-primary",
                        active ? "font-semibold text-primary" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 shrink-0 rounded-full",
                          layer.kind === "shot" ? "bg-emerald-500/70" : "bg-primary/70",
                        )}
                      />
                      <span className="truncate">{layerLabel(layer, t)}</span>
                    </button>
                    <div
                      className="relative h-5 min-w-0 flex-1 cursor-pointer touch-none select-none rounded bg-muted/50"
                      onPointerDown={(event) => {
                        select(layer.id, layer.kind);
                        scrubRef.current = true;
                        setTime(roundTime(timeAtClientX(event.clientX)));
                      }}
                    >
                      <div
                        className={cn(
                          "absolute inset-y-0.5 overflow-hidden rounded-sm border transition-colors",
                          timing
                            ? "border-primary/60 bg-primary/25 hover:bg-primary/35"
                            : "border-border bg-foreground/10 hover:bg-foreground/15",
                        )}
                        style={{
                          left: `${(startPoint / laneSpan) * 100}%`,
                          width: `${((endPoint - startPoint) / laneSpan) * 100}%`,
                        }}
                        onPointerDown={(event) =>
                          startTrackDrag(event, layer.id, layer.kind, "move", startPoint, endPoint)
                        }
                      >
                        <div
                          className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize rounded-l-sm"
                          onPointerDown={(event) =>
                            startTrackDrag(event, layer.id, layer.kind, "in", startPoint, endPoint)
                          }
                        />
                        <div
                          className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize rounded-r-sm"
                          onPointerDown={(event) =>
                            startTrackDrag(event, layer.id, layer.kind, "out", startPoint, endPoint)
                          }
                        />
                        {timing?.enter || timing?.exit ? (
                          <span className="pointer-events-none absolute inset-0 flex items-center justify-between px-2 text-[8px] font-medium uppercase tracking-wide text-primary/80">
                            <span>
                              {timing.enter
                                ? t(`timing.preset.${timing.enter}` as MessageKey)
                                : ""}
                            </span>
                            <span>
                              {timing.exit
                                ? t(`timing.preset.${timing.exit}` as MessageKey)
                                : ""}
                            </span>
                          </span>
                        ) : null}
                      </div>
                      {dots.map((dot) => (
                        <button
                          key={dot}
                          type="button"
                          aria-label={t("timeline.selectKeyframeAt", { time: formatTime(dot) })}
                          aria-pressed={active && selectedKeyframe?.t === dot}
                          onPointerDown={(event) => startKeyDrag(event, dot, layer.id, layer.kind)}
                          onClick={() => {
                            if (suppressClickRef.current) {
                              suppressClickRef.current = false;
                              return;
                            }
                            selectKeyframe(dot, layer.id, layer.kind);
                          }}
                          className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-ew-resize rounded-[1px] bg-muted-foreground/60 after:absolute after:-inset-1.5 after:content-[''] hover:scale-125 hover:bg-primary/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-pressed:z-20 aria-pressed:scale-125 aria-pressed:bg-primary aria-pressed:ring-2 aria-pressed:ring-primary/40 aria-pressed:ring-offset-1 aria-pressed:ring-offset-background"
                          style={{ left: `${(keyPos(dot) / laneSpan) * 100}%` }}
                        />
                      ))}
                      <div
                        className="pointer-events-none absolute inset-y-0 z-10 w-px bg-primary"
                        style={{ left: `${progress * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pb-1 pl-32 pr-2">
            {thumbs.length ? (
              <div className="relative h-14">
                {thumbLayout.items.map((thumb) => (
                  <button
                    key={thumb.t}
                    type="button"
                    onClick={() => setTime(thumb.t)}
                    className={cn(
                      "absolute top-0 h-14 -translate-x-1/2 overflow-hidden rounded-md border transition-colors duration-150",
                      Math.abs(thumb.t - time) < 0.12
                        ? "border-primary ring-2 ring-primary/25"
                        : "border-border hover:border-foreground/20",
                    )}
                    // Centers each preview under its keyframe; the first may hang
                    // into the empty label gutter, the last stays inside the panel.
                    style={{ left: `${thumb.center}px`, width: thumbLayout.width }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumb.data}
                      alt={t("timeline.frameAt", { time: formatTime(thumb.t) })}
                      className="block h-full w-full object-cover"
                    />
                    {thumbLayout.width >= 72 ? (
                      <span className="absolute bottom-0 right-0 bg-black/55 px-1 text-[9px] text-white">
                        {formatTime(thumb.t)}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            ) : (
              <p className="pb-1 text-[11px] text-muted-foreground/70">
                {t("timeline.emptyHint")}
              </p>
            )}
          </div>
        </div>
       ) : null}
      <Modal
        open={pendingInsert !== null}
        onClose={() => setPendingInsert(null)}
        title={t("timeline.insertKeyframe")}
        subtitle={pendingInsert ? t("timeline.chooseTracksHint", { time: formatTime(pendingInsert.time) }) : undefined}
      >
        <div className="max-h-64 space-y-1 overflow-y-auto px-5 py-4">
          {keyframeTracks.map((track) => {
            const checked = pendingInsert?.tracks.some(
              (item) => item.kind === track.kind && item.id === track.id,
            ) ?? false;
            return (
              <label
                key={`${track.kind}:${track.id}`}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm hover:bg-muted/60",
                  checked ? "border-primary/40 bg-primary/5" : "border-transparent",
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(event) => {
                    const nextChecked = event.target.checked;
                    setPendingInsert((pending) => pending && ({
                      ...pending,
                      tracks: nextChecked
                        ? [...pending.tracks, track]
                        : pending.tracks.filter((item) => item.kind !== track.kind || item.id !== track.id),
                    }));
                  }}
                  className="h-4 w-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
                <span className="min-w-0 truncate" title={track.label}>{track.label}</span>
              </label>
            );
          })}
        </div>
        <div className="flex justify-end gap-2 border-t border-border/60 px-5 py-4">
          <Btn variant="outline" onClick={() => setPendingInsert(null)}>
            {t("common.cancel")}
          </Btn>
          <Btn
            variant="primary"
            disabled={!pendingInsert?.tracks.length}
            onClick={() => {
              if (!pendingInsert) return;
              insertKeyframe(pendingInsert.time, pendingInsert.tracks);
              setPendingInsert(null);
            }}
          >
            {t("timeline.insertKeyframe")}
          </Btn>
        </div>
      </Modal>
      <Modal
        open={pendingOverwrite !== null}
        onClose={() => setPendingOverwrite(null)}
        title={t("timeline.replaceTitle")}
        subtitle={
          pendingOverwrite !== null
            ? t(
                pendingOverwrite.source === "clipboard"
                  ? "timeline.pasteReplaceHint"
                  : "timeline.replaceHint",
                {
                  time: formatTime(pendingOverwrite.time),
                  tracks: pendingOverwrite.source === "current"
                    ? keyframeTracks.filter((track) => pendingOverwrite.tracks.some(
                        (item) => item.kind === track.kind && item.id === track.id,
                      )).map((track) => track.label).join(", ")
                    : "",
                },
              )
            : undefined
        }
      >
        <div className="flex justify-end gap-2 px-5 pb-5 pt-4">
          <Btn variant="outline" onClick={() => setPendingOverwrite(null)}>
            {t("common.cancel")}
          </Btn>
          <Btn
            variant="danger"
            onClick={() => {
              if (pendingOverwrite === null) return;
              if (pendingOverwrite.source === "clipboard") {
                commitPaste(pendingOverwrite.time);
              } else {
                commitKeyframe(pendingOverwrite.time, pendingOverwrite.tracks);
              }
              setPendingOverwrite(null);
            }}
          >
            {t("timeline.replace")}
          </Btn>
        </div>
      </Modal>
    </div>
  );
}