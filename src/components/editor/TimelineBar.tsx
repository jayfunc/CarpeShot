"use client";

import type { RefObject } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  Film,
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
  channelKey,
  removeTimelineKeyframeAt,
  sampleTimelineSnapshot,
  snapshotScene,
  upsertTimelineKeyframe,
} from "@/lib/timeline";
import type { EasingId, KeyframeEasing, TimelineKeyframe } from "@/lib/scene/types";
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

function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds * 100 + 1e-6));
  const minutes = Math.floor(total / 6000);
  const secs = Math.floor((total % 6000) / 100);
  const hundredths = total % 100;
  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(hundredths).padStart(2, "0")}`;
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

export function TimelineBar({ canvasRef }: { canvasRef: RefObject<CanvasHandle | null> }) {
  const { t } = useI18n();
  const scene = useEditor((s) => s.scene);
  const update = useEditor((s) => s.update);
  const selectedId = useEditor((s) => s.selectedId);
  const selectedKind = useEditor((s) => s.selectedKind);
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

  const thumbsRef = useRef(thumbs);
  const copiedKeyframeRef = useRef<TimelineKeyframe | null>(null);

  const autoKeyRef = useRef(autoKey);
  const timeRef = useRef(time);
  const openRef = useRef(open);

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
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  // Anything editable from the properties panel becomes a keyframe at the playhead.
  useEffect(() => {
    let previous = JSON.stringify(snapshotScene(useEditor.getState().scene));
    return useEditor.subscribe((state) => {
      const current = state.scene;
      const next = JSON.stringify(snapshotScene(current));
      if (next === previous) return;
      previous = next;
      if (!autoKeyRef.current) return;
      if (!current.timeline) return;
      if (Date.now() - getLastHistoryJumpAt() < 400) return;
      const snapshot = snapshotScene(current);
      const at = Math.round(timeRef.current * 100) / 100;
      useEditor.getState().update(
        (s) => {
          if (!s.timeline) return;
          s.timeline.keyframes = upsertTimelineKeyframe(s.timeline.keyframes, at, snapshot);
        },
        { history: false },
      );
      const latest = useEditor.getState();
      if (latest.previewSnapshot && latest.scene.timeline) {
        const total = latest.scene.timeline.duration ?? 5;
        latest.setPreviewSnapshot(
          sampleTimelineSnapshot(
            latest.scene.timeline,
            total > 0 ? at / total : 0,
            snapshotScene(latest.scene),
          ),
        );
      }
    });
  }, []);

  const progress = duration > 0 ? Math.min(1, time / duration) : 0;

  useEffect(() => {
    if (!ready || !open) return;
    canvasRef.current?.previewTimeline(progress);
  }, [progress, signature, ready, open, canvasRef]);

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

  useEffect(() => {
    if (!ready || !open) return;
    const canvas = canvasRef.current;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        if (!canvas || !keyframes.length) {
          setThumbs([]);
          canvas?.previewTimeline(progress);
          return;
        }
        const existing = new Map(thumbsRef.current.map((item) => [item.t.toFixed(2), item.data]));
        const current = Math.round(timeRef.current * 100) / 100;
        const items: Array<{ t: number; data: string }> = [];
        for (const keyframe of [...keyframes].sort((a, b) => a.t - b.t).slice(0, 10)) {
          const t = Math.round(keyframe.t * 100) / 100;
          const cached = existing.get(t.toFixed(2));
          if (cached && t !== current) {
            items.push({ t, data: cached });
            continue;
          }
          const data =
            t === current
              ? await canvas.captureCurrentThumbnail(132)
              : await canvas.captureThumbnail(duration ? t / duration : 0, 132);
          if (cancelled) return;
          items.push({ t, data });
        }
        setThumbs(items);
        canvas.previewTimeline(progress);
      })();
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, ready, open, duration, canvasRef]);

  const commitKeyframe = (at: number) => {
    const state = useEditor.getState();
    const snapshot = snapshotScene(state.scene);
    update((s) => {
      const base = s.timeline ?? {
        duration: 5,
        loop: true,
        easing: "smooth" as const,
        keyframes: [],
      };
      s.timeline = {
        ...base,
        keyframes: upsertTimelineKeyframe(base.keyframes, at, snapshot),
      };
    });
  };

  const applyDuration = (next: number) => {
    const value = clamp(Math.round(next * 100) / 100, 1, 60);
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
  };

  const addKeyframe = () => {
    const at = Math.round(time * 100) / 100;
    const exists = (timeline?.keyframes ?? []).some(
      (keyframe) => Math.abs(keyframe.t - at) <= 0.06,
    );
    if (exists) {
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
    update((s) => {
      if (!s.timeline) return;
      s.timeline.keyframes = removeTimelineKeyframeAt(s.timeline.keyframes, time);
    });
  };

  const togglePlayback = () => {
    if (!playing && time >= duration) setTime(0);
    setPlaying((value) => !value);
  };

  const copyKeyframeLatest = useRef(copyKeyframe);
  const pasteKeyframeLatest = useRef(pasteKeyframe);
  const togglePlaybackLatest = useRef(togglePlayback);

  useEffect(() => {
    copyKeyframeLatest.current = copyKeyframe;
    pasteKeyframeLatest.current = pasteKeyframe;
    togglePlaybackLatest.current = togglePlayback;
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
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
      if (!start || !end) return [];
      return SHOT_CHANNELS.flatMap((prop) => {
        const key = channelKey("shot", selectedId, prop);
        const value = overrides[key];
        if (start[prop] === end[prop] && !value) return [];
        return [{ key, label: CHANNEL_LABELS[prop], value }];
      });
    }
    const start = segment.start.state.annotations?.[selectedId];
    const end = segment.end.state.annotations?.[selectedId];
    if (!start || !end) return [];
    return ANNOTATION_CHANNELS.flatMap((prop) => {
      const key = channelKey("annotation", selectedId, prop);
      const value = overrides[key];
      const a = start[prop];
      const b = end[prop];
      const differs = typeof a === "number" && typeof b === "number" && a !== b;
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
    <div className="shrink-0 border-t border-border/70 bg-card">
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
        <Btn variant="outline" className="h-8 shrink-0" onClick={addKeyframe}>
          <Plus className="h-3.5 w-3.5" />
          {t("timeline.keyframe")}
        </Btn>
        <IconBtn
          label={t("timeline.deleteKeyframe")}
          className="h-8 w-8"
          disabled={!nearKeyframe}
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
        <div className="flex shrink-0 items-center gap-1.5">
          <div className="w-32">
            <Segmented
              columns={3}
              size="sm"
              value={String(duration) as "3" | "5" | "10"}
              options={[
                { value: "3", label: "3s" },
                { value: "5", label: "5s" },
                { value: "10", label: "10s" },
              ]}
              onChange={(value) => applyDuration(Number(value))}
            />
          </div>
          <div className="relative">
            <Input
              key={duration}
              defaultValue={String(duration)}
              inputMode="decimal"
              aria-label={t("timeline.durationSeconds")}
              className="h-8 w-16 pr-5 text-xs tabular-nums"
              onBlur={(event) => {
                const parsed = Number(event.target.value);
                if (Number.isFinite(parsed) && parsed > 0) applyDuration(parsed);
                else event.target.value = String(duration);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") (event.target as HTMLInputElement).blur();
              }}
            />
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground">
              s
            </span>
          </div>
        </div>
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
            <p className="text-[11px] text-muted-foreground/70">
              {t("timeline.hint")}
            </p>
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