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
  captureAnnotationValues,
  captureShotValues,
  channelKey,
  diffSnapshot,
  keyframeHasElement,
  minimumTimelineDuration,
  moveTimelineKeyframe,
  removeElementFromKeyframeAt,
  removeTimelineKeyframeAt,
  snapshotScene,
  upsertTimelineKeyframe,
} from "@/lib/timeline";
import {
  applyStaggerTiming,
  normalizeTiming,
} from "@/lib/scene/timing";
import { orderedLayers } from "@/lib/scene/ops";
import { layerLabel } from "@/lib/scene/labels";
import type {
  AnimSnapshot,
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

const SHOT_CHANNELS = [
  "x",
  "y",
  "zoom",
  "opacity",
  "rotation",
  "radius",
  "tiltX",
  "tiltY",
  "shadowBlur",
  "shadowOffsetX",
  "shadowOffsetY",
  "shadowOpacity",
] as const;

const ANNOTATION_CHANNELS = [
  "x",
  "y",
  "rotation",
  "opacity",
  "tiltX",
  "tiltY",
  "width",
  "height",
  "fontSize",
  "strokeWidth",
  "strength",
] as const;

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
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [autoKey, setAutoKey] = useState(true);
  const [thumbs, setThumbs] = useState<Array<{ t: number; data: string }>>([]);
  const [pendingOverwrite, setPendingOverwrite] = useState<{
    time: number;
    source: "current" | "clipboard";
  } | null>(null);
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
      if (!autoKeyRef.current) return;
      if (!state.scene.timeline) return;
      if (Date.now() - getLastHistoryJumpAt() < 400) return;
      const at = Math.round(timeRef.current * 100) / 100;
      useEditor.getState().update(
        (s) => {
          if (!s.timeline) return;
          s.timeline.keyframes = upsertTimelineKeyframe(s.timeline.keyframes, at, patch);
        },
        { history: false },
      );
      const latest = useEditor.getState();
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

  const startKeyDrag = (event: ReactPointerEvent<HTMLButtonElement>, from: number) => {
    event.stopPropagation();
    event.preventDefault();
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
  const laneSpan = duration > 0 ? duration : 1;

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

  // Keys the selected element when there is one, so manual keyframes stay per-element.
  const commitKeyframe = (at: number) => {
    const { scene, selectedId: id, selectedKind: kind } = useEditor.getState();
    const shot = kind === "shot" && id ? scene.shots.find((item) => item.id === id) : undefined;
    const annotation =
      kind === "annotation" && id ? scene.annotations.find((item) => item.id === id) : undefined;
    let state: AnimSnapshot;
    if (shot) {
      state = { shots: { [shot.id]: captureShotValues(shot) } };
    } else if (annotation) {
      state = { shots: {}, annotations: { [annotation.id]: captureAnnotationValues(annotation) } };
    } else {
      state = snapshotScene(scene);
    }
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

  const addKeyframe = () => {
    const at = Math.round(time * 100) / 100;
    const frame = (timeline?.keyframes ?? []).find(
      (keyframe) => Math.abs(keyframe.t - at) <= 0.06,
    );
    const { selectedId: id, selectedKind: kind } = useEditor.getState();
    const replaces = frame
      ? id && kind
        ? keyframeHasElement(frame, kind, id)
        : true
      : false;
    if (replaces) {
      setPendingOverwrite({ time: at, source: "current" });
      return;
    }
    commitKeyframe(at);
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
      s.timeline.keyframes =
        id && kind
          ? removeElementFromKeyframeAt(s.timeline.keyframes, time, kind, id)
          : removeTimelineKeyframeAt(s.timeline.keyframes, time);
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
      const at = timeRef.current;
      if (id && kind) {
        return frames.some(
          (keyframe) =>
            Math.abs(keyframe.t - at) < 0.12 && keyframeHasElement(keyframe, kind, id),
        );
      }
      return frames.some((keyframe) => Math.abs(keyframe.t - at) < 0.12);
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
  const selectedKeyedAtPlayhead = Boolean(
    selectedId &&
      selectedKind &&
      keyframes.some(
        (keyframe) =>
          Math.abs(keyframe.t - time) < 0.12 &&
          keyframeHasElement(keyframe, selectedKind, selectedId),
      ),
  );
  const canDeleteKeyframe = selectedKind ? selectedKeyedAtPlayhead : nearKeyframe;

  const sortedKeyframes = useMemo(
    () => [...keyframes].sort((a, b) => a.t - b.t),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signature],
  );

  const segment = useMemo(() => {
    if (sortedKeyframes.length < 2) return null;
    let index = -1;
    for (let i = 0; i < sortedKeyframes.length - 1; i += 1) {
      if (time >= sortedKeyframes[i].t && time < sortedKeyframes[i + 1].t) {
        index = i;
        break;
      }
    }
    if (index === -1) {
      index = time < sortedKeyframes[0].t ? 0 : sortedKeyframes.length - 2;
    }
    return { start: sortedKeyframes[index], end: sortedKeyframes[index + 1] };
  }, [sortedKeyframes, time]);

  const segmentEasing = segment?.start.out?.easing;
  const effectiveSegmentEasing = segmentEasing ?? (timeline?.easing ?? "smooth");
  const segmentChannels = segment?.start.out?.channels;
  const hasSegmentOverrides = Boolean(
    segmentEasing || (segmentChannels && Object.keys(segmentChannels).length),
  );

  type ChannelRow = { key: string; label: MessageKey; value: EasingId | undefined };

  const channelRows = useMemo<ChannelRow[]>(() => {
    if (!segment || !selectedId || !selectedKind) return [];
    const overrides = segment.start.out?.channels ?? {};
    if (selectedKind === "shot") {
      const start = segment.start.state.shots[selectedId];
      const end = segment.end.state.shots[selectedId];
      if (!start && !end) return [];
      return SHOT_CHANNELS.flatMap((prop) => {
        const key = channelKey("shot", selectedId, prop);
        const value = overrides[key];
        const a = start?.[prop];
        const b = end?.[prop];
        if (a === b && !value) return [];
        return [{ key, label: CHANNEL_LABELS[prop], value }];
      });
    }
    const start = segment.start.state.annotations?.[selectedId];
    const end = segment.end.state.annotations?.[selectedId];
    if (!start && !end) return [];
    return ANNOTATION_CHANNELS.flatMap((prop) => {
      const key = channelKey("annotation", selectedId, prop);
      const value = overrides[key];
      const a = start?.[prop];
      const b = end?.[prop];
      const differs = a !== b && (typeof a === "number" || typeof b === "number");
      if (!differs && !value) return [];
      return [{ key, label: CHANNEL_LABELS[prop], value }];
    });
  }, [segment, selectedId, selectedKind]);

  const mutateSegmentEasing = (mutator: (out: KeyframeEasing) => void) => {
    const at = segment?.start.t;
    if (at === undefined) return;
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
    mutateSegmentEasing((out) => {
      if (value === "default") delete out.easing;
      else out.easing = value;
    });
  };

  const applyChannelEasing = (channel: string, value: "segment" | EasingId) => {
    mutateSegmentEasing((out) => {
      const channels = { ...(out.channels ?? {}) };
      if (value === "segment") delete channels[channel];
      else channels[channel] = value;
      if (Object.keys(channels).length) out.channels = channels;
      else delete out.channels;
    });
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
              {segment ? (
                <Popover>
                  <PopoverTrigger asChild>
                    <Btn
                      variant="outline"
                      className="h-8 shrink-0 gap-1.5 px-2.5 text-xs data-[state=open]:border-primary data-[state=open]:bg-primary/10 data-[state=open]:text-primary"
                    >
                      <span className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            hasSegmentOverrides ? "bg-primary" : "hidden",
                          )}
                        />
                        {t("timeline.segmentEasing")}
                      </span>
                      <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                    </Btn>
                  </PopoverTrigger>
                  <PopoverContent
                    side="top"
                    align="start"
                    sideOffset={10}
                    className="w-[26rem] p-0"
                  >
                    <div className="max-h-[min(70vh,32rem)] overflow-y-auto p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                          {t("timeline.segment", {
                            from: formatTime(segment.start.t),
                            to: formatTime(segment.end.t),
                          })}
                        </span>
                      </div>
                      <div className="mt-2 [&_button]:px-1">
                        <Segmented
                          columns={6}
                          size="sm"
                          value={segmentEasing ?? "default"}
                          options={[
                            { value: "default", label: t("timeline.followDefault") },
                            ...EASING_OPTIONS.map((option) => ({
                              value: option.id,
                              label: t(easingKeys[option.id]),
                            })),
                          ]}
                          onChange={(value) =>
                            applySegmentEasing(value as "default" | EasingId)
                          }
                        />
                      </div>

                      <div className="mt-4 border-t border-border/60 pt-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                            {t("timeline.channelEasing")}
                          </span>
                          {!selectedKind ? (
                            <span className="text-[11px] text-muted-foreground/70">
                              {t("timeline.channelHint")}
                            </span>
                          ) : channelRows.length === 0 ? (
                            <span className="text-[11px] text-muted-foreground/70">
                              {t("timeline.noChannelChanges")}
                            </span>
                          ) : null}
                        </div>

                        {channelRows.length ? (
                          <div className="mt-1.5">
                            {channelRows.map((row) => (
                              <div
                                key={row.key}
                                className="flex items-center justify-between gap-3 border-b border-border/40 py-1.5 last:border-b-0"
                              >
                                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                  <span
                                    className={cn(
                                      "h-1.5 w-1.5 rounded-full",
                                      row.value ? "bg-primary" : "bg-transparent",
                                    )}
                                  />
                                  {t(row.label)}
                                </span>
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <button
                                      type="button"
                                      className="flex h-7 min-w-28 items-center justify-between gap-1 rounded-md border border-border bg-card px-2 text-[11px] text-muted-foreground hover:border-foreground/20"
                                    >
                                      <span className="truncate">
                                        {row.value
                                          ? t(easingKeys[row.value])
                                          : t("timeline.followSegment")}
                                      </span>
                                      <ChevronDown className="h-3 w-3 opacity-60" />
                                    </button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-44">
                                    <DropdownMenuRadioGroup
                                      value={row.value ?? "segment"}
                                      onValueChange={(value) =>
                                        applyChannelEasing(row.key, value as "segment" | EasingId)
                                      }
                                    >
                                      <DropdownMenuRadioItem value="segment">
                                        {t("timeline.followSegment")} ·{" "}
                                        {t(easingKeys[effectiveSegmentEasing])}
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
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>
              ) : null}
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
              <div className="flex items-center gap-2 border-b border-border/40 px-2 py-1">
                <div className="flex w-28 shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Film className="h-3 w-3 shrink-0" />
                  <span className="truncate">{t("timeline.camera")}</span>
                </div>
                <div
                  ref={lanesRef}
                  className="relative h-5 min-w-0 flex-1 cursor-pointer touch-none select-none rounded bg-muted/50"
                  onPointerDown={(event) => {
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
                        aria-label={t("timeline.frameAt", { time: formatTime(keyframe.t) })}
                        onPointerDown={(event) => startKeyDrag(event, keyframe.t)}
                        onClick={() => {
                          if (suppressClickRef.current) {
                            suppressClickRef.current = false;
                            return;
                          }
                          setTime(keyframe.t);
                        }}
                        className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-ew-resize rounded-[1px] bg-primary after:absolute after:-inset-1.5 after:content-[''] hover:scale-125"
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
                const active = selectedId === layer.id;
                return (
                  <div
                    key={layer.id}
                    className={cn(
                      "flex items-center gap-2 border-b border-border/40 px-2 py-1 last:border-b-0",
                      active && "bg-primary/5",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => select(layer.id, layer.kind)}
                      className="flex w-28 shrink-0 items-center gap-1.5 text-left text-[11px] text-muted-foreground hover:text-foreground"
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
                          aria-label={t("timeline.frameAt", { time: formatTime(dot) })}
                          onPointerDown={(event) => startKeyDrag(event, dot)}
                          onClick={() => {
                            if (suppressClickRef.current) {
                              suppressClickRef.current = false;
                              return;
                            }
                            setTime(dot);
                          }}
                          className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-ew-resize rounded-[1px] bg-primary after:absolute after:-inset-1.5 after:content-[''] hover:scale-125"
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

          <div className="flex items-end gap-2 overflow-x-auto pb-1">
            {thumbs.length ? (
              thumbs.map((thumb) => (
                <button
                  key={thumb.t}
                  type="button"
                  onClick={() => setTime(thumb.t)}
                  className={cn(
                    "relative w-24 shrink-0 overflow-hidden rounded-md border transition-colors duration-150",
                    Math.abs(thumb.t - time) < 0.12
                      ? "border-primary ring-2 ring-primary/25"
                      : "border-border hover:border-foreground/20",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={thumb.data}
                    alt={t("timeline.frameAt", { time: formatTime(thumb.t) })}
                    className="block h-14 w-full object-cover"
                  />
                  <span className="absolute bottom-0 right-0 bg-black/55 px-1 text-[9px] text-white">
                    {formatTime(thumb.t)}
                  </span>
                </button>
              ))
            ) : (
              <p className="pb-1 text-[11px] text-muted-foreground/70">
                {t("timeline.emptyHint")}
              </p>
            )}
          </div>
        </div>
       ) : null}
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
                { time: formatTime(pendingOverwrite.time) },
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
                commitKeyframe(pendingOverwrite.time);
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