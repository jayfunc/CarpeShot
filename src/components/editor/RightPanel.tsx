"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n";
import type { PointerEvent as ReactPointerEvent } from "react";
import {
  ArrowUpRight,
  Ban,
  Blend,
  ChevronDown,
  ChevronUp,
  Circle,
  Code2,
  Eye,
  EyeOff,
  Frame,
  Grid3X3,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Pencil,
  Pipette,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Type as TypeIcon,
  Upload,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useEditor } from "@/lib/store";
import { Btn, IconBtn, KeyframeHint, PanelSection, Segmented, SliderRow } from "@/components/ui";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ColorField } from "@/components/ui/color-picker";
import {
  ASPECT_PRESETS,
  GRADIENT_PRESETS,
  SOLID_PRESETS,
  backdropOf,
} from "@/lib/scene/defaults";
import { fitShots, moveLayer, orderedLayers, resizeArtboard } from "@/lib/scene/ops";
import { frameKindOf, frameStyleOf } from "@/lib/scene/frames";
import type { FrameStyle } from "@/lib/scene/frames";
import type { SceneLayer } from "@/lib/scene/ops";
import { annotationContentLabel, layerLabel } from "@/lib/scene/labels";
import type {
  Annotation,
  BackdropSettings,
  Background,
  ElementTiming,
  EnterExitPreset,
  PatternId,
  Shot,
} from "@/lib/scene/types";
import { normalizeTiming, PRESET_OPTIONS, round2 } from "@/lib/scene/timing";
import { applySnapshotToScene, extendTimelineForMaterials } from "@/lib/timeline";
import { applyDeviceShape, getDevice } from "@/lib/devices";
import { CODE_THEME_OPTIONS, themeIdOf } from "@/lib/code";
import { CODE_FONTS, TEXT_FONTS, fontIdOf, fontStack } from "@/lib/fonts";
import { SHADOW_OVERLAYS, shadowOverlayDataUrl } from "@/lib/backdrop";
import { MESH_PRESETS, meshCss } from "@/lib/mesh";
import { projectQuad } from "@/lib/perspective";
import {
  getCustomGradientsServerSnapshot,
  getCustomGradientsSnapshot,
  getCustomMeshesServerSnapshot,
  getCustomMeshesSnapshot,
  getCustomSolidsServerSnapshot,
  getCustomSolidsSnapshot,
  saveCustomGradients,
  saveCustomMeshes,
  saveCustomSolids,
  subscribeCustomPresets,
} from "@/lib/customPresets";
import type { CustomMeshPreset } from "@/lib/customPresets";
import { paletteGradient, paletteRandomPair } from "@/lib/palette";
import { extractFramePalette } from "@/lib/framePalette";
import { DeviceDialog } from "./DeviceDialog";
import { clamp, cn, baseName, fileToDataUrl, imageSize, uid } from "@/lib/utils";
import { toast } from "sonner";
import { loadVideoInfo } from "@/lib/video";

function NumberField({
  label,
  value,
  min = 64,
  max = 8192,
  onCommit,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onCommit: (value: number) => void;
}) {
  return (
    <label className="min-w-0 flex-1">
      <span className="mb-1 block text-[11px] text-muted-foreground/70">{label}</span>
      <Input
        key={value}
        defaultValue={String(value)}
        inputMode="numeric"
        onBlur={(event) => {
          const parsed = Number(event.target.value);
          if (Number.isFinite(parsed)) onCommit(clamp(Math.round(parsed), min, max));
          else event.target.value = String(value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") (event.target as HTMLInputElement).blur();
        }}
      />
    </label>
  );
}

function Swatch({
  background,
  active,
  onClick,
  onRemove,
  removeLabel,
}: {
  background: string;
  active: boolean;
  onClick: () => void;
  onRemove?: () => void;
  removeLabel?: string;
}) {
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "h-8 w-full rounded-lg border transition-[border-color,box-shadow] duration-150 ease-out",
          active
            ? "border-primary ring-2 ring-primary/25"
            : "border-border hover:border-foreground/20",
        )}
        style={{ background }}
      />
      {onRemove ? (
        <button
          type="button"
          aria-label={removeLabel}
          onClick={(event) => {
            event.stopPropagation();
            onRemove();
          }}
          className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-border bg-card text-muted-foreground opacity-0 shadow-sm transition-opacity duration-150 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
        >
          <X className="h-2.5 w-2.5" />
        </button>
      ) : null}
    </div>
  );
}

function meshColorsOf(background: Extract<Background, { type: "mesh" }>) {
  return (
    background.colors ??
    MESH_PRESETS.find((preset) => preset.id === background.preset)?.colors ??
    MESH_PRESETS[0].colors
  );
}

function sameColors(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((color, index) => color.toLowerCase() === b[index].toLowerCase());
}

const SHADOW_STYLES = [
  { id: "hug", blur: 20, opacity: 0.5, offsetY: 6 },
  { id: "soft", blur: 42, opacity: 0.3, offsetY: 12 },
  { id: "spread", blur: 60, opacity: 0.28, offsetY: 22 },
] as const;

function shadowStyleOf(shadow: Shot["shadow"]) {
  if (!shadow.enabled) return null;
  const style = SHADOW_STYLES.find(
    (item) => item.blur === shadow.blur && Math.abs(item.opacity - shadow.opacity) < 0.001,
  );
  return style?.id ?? null;
}

function ModeSwitch({
  value,
  onChange,
}: {
  value: "preset" | "manual";
  onChange: (value: "preset" | "manual") => void;
}) {
  const { t } = useI18n();
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as "preset" | "manual");
      }}
      className="flex shrink-0 gap-1"
    >
      {(["preset", "manual"] as const).map((mode) => (
        <ToggleGroupItem
          key={mode}
          value={mode}
          className="h-6 rounded-md border border-border px-2 text-[11px] leading-none text-muted-foreground data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-primary"
        >
          {t(mode === "preset" ? "shot.presetMode" : "shot.manualMode")}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function ShadowControls({
  shadow,
  onPatch,
}: {
  shadow: Shot["shadow"];
  onPatch: (patch: Partial<Shot>, history?: boolean) => void;
}) {
  const { t } = useI18n();
  const styleId = shadowStyleOf(shadow);
  const [tab, setTab] = useState<"preset" | "manual">(
    shadow.enabled && !styleId ? "manual" : "preset",
  );
  const distance = Math.max(Math.abs(shadow.offsetX ?? 0), Math.abs(shadow.offsetY));
  const lightKey =
    Math.abs(shadow.offsetX ?? 0) < 0.5 && Math.abs(shadow.offsetY) < 0.5
      ? "0,0"
      : `${Math.sign(shadow.offsetX ?? 0)},${Math.sign(shadow.offsetY)}`;

  const patchShadow = (patch: Partial<Shot["shadow"]>, history = true) =>
    onPatch({ shadow: { ...shadow, ...patch } }, history);

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{t("shot.shadow")}</span>
        <ModeSwitch value={tab} onChange={setTab} />
      </div>
      {tab === "preset" ? (
        <Segmented
          columns={4}
          size="sm"
          value={!shadow.enabled ? "none" : (styleId ?? "")}
          options={[
            { value: "none", label: t("common.none") },
            { value: "hug", label: t("shot.hug") },
            { value: "soft", label: t("shot.smooth") },
            { value: "spread", label: t("shot.spread") },
          ]}
          onChange={(id) => {
            if (id === "none") {
              patchShadow({ enabled: false });
              return;
            }
            const style = SHADOW_STYLES.find((item) => item.id === id);
            if (!style) return;
            patchShadow({
              enabled: true,
              blur: style.blur,
              opacity: style.opacity,
              offsetX: 0,
              offsetY: style.offsetY,
            });
          }}
        />
      ) : (
        <>
          <SliderRow
            label={t("panel.blur")}
            animatable
            value={shadow.blur}
            min={0}
            max={120}
            onChange={(value) => patchShadow({ enabled: true, blur: value }, false)}
          />
          <SliderRow
            label={t("panel.opacity")}
            animatable
            value={Math.round(shadow.opacity * 100)}
            min={0}
            max={80}
            suffix="%"
            onChange={(value) => patchShadow({ enabled: true, opacity: value / 100 }, false)}
          />
          <SliderRow
            label={t("shot.distance")}
            animatable
            value={Math.round(distance)}
            min={0}
            max={80}
            onChange={(value) => {
              const dx = Math.sign(shadow.offsetX ?? 0);
              const dy = Math.sign(shadow.offsetY);
              const hasDirection = dx !== 0 || dy !== 0;
              patchShadow(
                {
                  enabled: true,
                  offsetX: (hasDirection ? dx : 0) * value,
                  offsetY: (hasDirection ? dy : 1) * value,
                },
                false,
              );
            }}
          />
        </>
      )}
      {tab === "manual" || shadow.enabled ? (
        <div className="space-y-1.5">
          <span className="block text-xs text-muted-foreground">{t("shot.light")}</span>
          <ToggleGroup
            type="single"
            value={lightKey}
            onValueChange={(value) => {
              if (!value) return;
              const [dx, dy] = value.split(",").map(Number);
              const magnitude = dx === 0 && dy === 0 ? 0 : Math.max(12, distance);
              patchShadow({
                enabled: true,
                offsetX: dx * magnitude,
                offsetY: dy * magnitude,
              });
            }}
            className="grid w-full grid-cols-3 gap-1"
          >
            {[
              { dx: -1, dy: -1, glyph: "↖", label: t("shot.dirTopLeft") },
              { dx: 0, dy: -1, glyph: "↑", label: t("shot.dirTop") },
              { dx: 1, dy: -1, glyph: "↗", label: t("shot.dirTopRight") },
              { dx: -1, dy: 0, glyph: "←", label: t("shot.dirLeft") },
              { dx: 0, dy: 0, glyph: "•", label: t("shot.dirAmbient") },
              { dx: 1, dy: 0, glyph: "→", label: t("shot.dirRight") },
              { dx: -1, dy: 1, glyph: "↙", label: t("shot.dirBottomLeft") },
              { dx: 0, dy: 1, glyph: "↓", label: t("shot.dirBottom") },
              { dx: 1, dy: 1, glyph: "↘", label: t("shot.dirBottomRight") },
            ].map((direction) => (
              <ToggleGroupItem
                key={direction.label}
                value={`${direction.dx},${direction.dy}`}
                aria-label={direction.label}
                className="h-8 w-full rounded-md border border-border text-[11px] leading-none text-muted-foreground data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-primary"
              >
                {direction.glyph}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      ) : null}
    </>
  );
}

const FRAME_STYLES: Array<{ id: FrameStyle; label: MessageKey; hint: MessageKey }> = [
  { id: "none", label: "common.none", hint: "common.none" },
  { id: "chrome", label: "shot.frameChrome", hint: "shot.frameChromeHint" },
  { id: "windows", label: "shot.frameWindows", hint: "shot.frameWindowsHint" },
];

const BORDER_RADII = { sharp: 0, smooth: 24, round: 48 } as const;

function BorderControls({
  radius,
  onPatch,
}: {
  radius: number;
  onPatch: (patch: Partial<Shot>, history?: boolean) => void;
}) {
  const { t } = useI18n();
  const matched =
    radius === BORDER_RADII.sharp
      ? "sharp"
      : radius === BORDER_RADII.smooth
        ? "smooth"
        : radius === BORDER_RADII.round
          ? "round"
          : null;
  const [tab, setTab] = useState<"preset" | "manual">(matched ? "preset" : "manual");

  return (
    <div className="mt-5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-medium text-muted-foreground">{t("shot.border")}</h3>
        <ModeSwitch value={tab} onChange={setTab} />
      </div>
      {tab === "preset" ? (
        <Segmented
          columns={3}
          size="sm"
          value={matched ?? ""}
          options={[
            { value: "sharp", label: t("shot.sharp") },
            { value: "smooth", label: t("shot.smooth") },
            { value: "round", label: t("shot.round") },
          ]}
          onChange={(mode) => onPatch({ radius: BORDER_RADII[mode as keyof typeof BORDER_RADII] })}
        />
      ) : (
        <>
          <SliderRow
            label={t("panel.cornerRadius")}
            animatable
            value={radius}
            min={0}
            max={80}
            onChange={(value) => onPatch({ radius: value }, false)}
          />
          <button
            type="button"
            className="text-[11px] font-medium text-muted-foreground hover:text-foreground"
            onClick={() => onPatch({ radius: 12 })}
          >
            {t("shot.resetBorder")}
          </button>
        </>
      )}
    </div>
  );
}

function Toggle({ checked, onChange, label, animatable = false, discrete = false }: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  animatable?: boolean;
  discrete?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        {label}
        {animatable ? <KeyframeHint discrete={discrete} /> : null}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}

const TILT_PRESETS: Array<{ id: string; rx: number; ry: number; label: MessageKey }> = [
  { id: "top-left", rx: -16, ry: 16, label: "shot.dirTopLeft" },
  { id: "top", rx: -22, ry: 0, label: "shot.dirTop" },
  { id: "top-right", rx: -16, ry: -16, label: "shot.dirTopRight" },
  { id: "left", rx: 0, ry: 22, label: "shot.dirLeft" },
  { id: "flat", rx: 0, ry: 0, label: "common.none" },
  { id: "right", rx: 0, ry: -22, label: "shot.dirRight" },
  { id: "bottom-left", rx: 16, ry: 16, label: "shot.dirBottomLeft" },
  { id: "bottom", rx: 22, ry: 0, label: "shot.dirBottom" },
  { id: "bottom-right", rx: 16, ry: -16, label: "shot.dirBottomRight" },
];

function TiltPresetThumb({ rx, ry }: { rx: number; ry: number }) {
  const quad = projectQuad(28, 18, 0, rx, ry);
  const xs = quad.map((point) => point.x);
  const ys = quad.map((point) => point.y);
  const dx = 22 - (Math.min(...xs) + Math.max(...xs)) / 2;
  const dy = 15 - (Math.min(...ys) + Math.max(...ys)) / 2;
  const points = quad
    .map((point) => `${(point.x + dx).toFixed(2)},${(point.y + dy).toFixed(2)}`)
    .join(" ");
  return (
    <svg viewBox="0 0 44 30" className="h-7 w-12" aria-hidden="true">
      <polygon
        points={points}
        fill="currentColor"
        fillOpacity={0.18}
        stroke="currentColor"
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TiltPad({
  rx,
  ry,
  onChange,
  onReset,
}: {
  rx: number;
  ry: number;
  onChange: (rx: number, ry: number) => void;
  onReset: () => void;
}) {
  const { t } = useI18n();
  const drag = useRef<{ x: number; y: number; rx: number; ry: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [tab, setTab] = useState<"preset" | "manual">(() =>
    TILT_PRESETS.some(
      (preset) => Math.abs(rx - preset.rx) < 0.05 && Math.abs(ry - preset.ry) < 0.05,
    )
      ? "preset"
      : "manual",
  );
  const tilted = Math.abs(rx) > 0.01 || Math.abs(ry) > 0.01;

  const start = (event: ReactPointerEvent<HTMLDivElement>) => {
    drag.current = { x: event.clientX, y: event.clientY, rx, ry };
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current) return;
    const nextRx = clamp(current.rx + (event.clientY - current.y) * 0.35, -45, 45);
    const nextRy = clamp(current.ry - (event.clientX - current.x) * 0.35, -45, 45);
    onChange(Math.round(nextRx * 10) / 10, Math.round(nextRy * 10) / 10);
  };
  const end = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
  };

  const knobX = 50 + (ry / 45) * 38;
  const knobY = 50 + (rx / 45) * 38;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-medium text-muted-foreground">{t("shot.tilt")}</h3>
        <ModeSwitch value={tab} onChange={setTab} />
      </div>
      {tab === "preset" ? (
        <div className="grid grid-cols-3 gap-1.5">
          {TILT_PRESETS.map((preset) => {
            const activePreset =
              Math.abs(rx - preset.rx) < 0.05 && Math.abs(ry - preset.ry) < 0.05;
            return (
              <Tooltip key={preset.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={t(preset.label)}
                    aria-pressed={activePreset}
                    onClick={() => onChange(preset.rx, preset.ry)}
                    className={cn(
                      "flex items-center justify-center rounded-md border py-1.5 transition-colors",
                      activePreset
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-card text-muted-foreground hover:border-foreground/20 hover:bg-muted/60",
                    )}
                  >
                    <TiltPresetThumb rx={preset.rx} ry={preset.ry} />
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  {t(preset.label)} · X {preset.rx}° / Y {preset.ry}°
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  onPointerDown={start}
                  onPointerMove={move}
                  onPointerUp={end}
                  onPointerCancel={end}
                  onDoubleClick={onReset}
                  aria-label={t("shot.tiltPad")}
                  className="relative h-20 w-24 touch-none select-none rounded-lg border border-border bg-gradient-to-br from-muted to-card"
                  style={{ cursor: dragging ? "grabbing" : "grab" }}
                >
                  <div className="pointer-events-none absolute left-1/2 top-0 h-full w-px bg-border" />
                  <div className="pointer-events-none absolute left-0 top-1/2 h-px w-full bg-border" />
                  <div
                    className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-primary/20 shadow-sm"
                    style={{ left: `${knobX}%`, top: `${knobY}%` }}
                  />
                </div>
              </TooltipTrigger>
              <TooltipContent>{t("shot.tiltPad")}</TooltipContent>
            </Tooltip>
            <div className="text-[11px] leading-relaxed text-muted-foreground">
              <div>
                X <span className="tabular-nums">{rx.toFixed(0)}°</span>
              </div>
              <div>
                Y <span className="tabular-nums">{ry.toFixed(0)}°</span>
              </div>
              <div className="text-muted-foreground/70">{t("shot.dragBall")}</div>
            </div>
          </div>
          <SliderRow
            label={t("shot.tiltX")}
            animatable
            value={rx}
            min={-45}
            max={45}
            suffix="°"
            onChange={(value) => onChange(value, ry)}
          />
          <SliderRow
            label={t("shot.tiltY")}
            animatable
            value={ry}
            min={-45}
            max={45}
            suffix="°"
            onChange={(value) => onChange(rx, value)}
          />
          {tilted ? (
            <button
              type="button"
              className="text-[11px] font-medium text-primary hover:text-primary"
              onClick={onReset}
            >
              {t("shot.resetTilt")}
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}

function FrameTextInput({
  label,
  value,
  placeholder,
  onCommit,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onCommit: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] text-muted-foreground/70">{label}</span>
      <Input
        key={value}
        defaultValue={value}
        placeholder={placeholder}
        className="h-7 text-xs"
        onBlur={(event) => {
          if (event.target.value !== value) onCommit(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") (event.target as HTMLInputElement).blur();
        }}
      />
    </label>
  );
}

function SecondsField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number;
  onCommit: (value: number) => void;
}) {
  return (
    <label className="min-w-0 flex-1">
      <span className="mb-1 block text-[11px] text-muted-foreground/70">{label}</span>
      <div className="relative">
        <Input
          key={`${label}:${value}`}
          defaultValue={String(value)}
          inputMode="decimal"
          className="h-8 pr-5 text-xs tabular-nums"
          onBlur={(event) => {
            const parsed = Number(event.target.value);
            if (Number.isFinite(parsed)) onCommit(parsed);
            else event.target.value = String(value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") (event.target as HTMLInputElement).blur();
          }}
        />
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground">
          s
        </span>
      </div>
    </label>
  );
}

function TimingSection({
  timing,
  duration,
  onPatch,
}: {
  timing: ElementTiming | undefined;
  duration: number;
  onPatch: (timing: ElementTiming | undefined) => void;
}) {
  const { t } = useI18n();
  const commit = (patch: Partial<ElementTiming>) => {
    const base: ElementTiming = timing ?? { in: 0, out: duration };
    onPatch(normalizeTiming({ ...base, ...patch }, duration));
  };
  const setPreset = (side: "enter" | "exit", value: string) => {
    if (!timing && value === "none") return;
    const next = value === "none" ? undefined : (value as EnterExitPreset);
    commit(side === "enter" ? { enter: next } : { exit: next });
  };
  const presetOptions = [
    { value: "none", label: t("timing.preset.none") },
    ...PRESET_OPTIONS.map((preset) => ({
      value: preset,
      label: t(`timing.preset.${preset}` as MessageKey),
    })),
  ];
  return (
    <PanelSection
      title={t("timing.title")}
      action={
        timing ? (
          <Btn
            variant="ghost"
            className="h-6 px-1.5 text-[11px]"
            onClick={() => onPatch(undefined)}
          >
            {t("timing.reset")}
          </Btn>
        ) : undefined
      }
    >
      <div className="flex items-end gap-2">
        <SecondsField
          label={t("timing.in")}
          value={round2(timing?.in ?? 0)}
          onCommit={(value) => commit({ in: value })}
        />
        <SecondsField
          label={t("timing.out")}
          value={round2(timing?.out ?? duration)}
          onCommit={(value) => commit({ out: value })}
        />
      </div>
      <div className="mt-3 space-y-2">
        <h3 className="text-[11px] font-medium text-muted-foreground">
          {t("timing.enter")}
        </h3>
        <Segmented
          columns={6}
          size="sm"
          value={timing?.enter ?? "none"}
          options={presetOptions}
          onChange={(value) => setPreset("enter", value)}
        />
        <h3 className="pt-3 text-[11px] font-medium text-muted-foreground">
          {t("timing.exit")}
        </h3>
        <Segmented
          columns={6}
          size="sm"
          value={timing?.exit ?? "none"}
          options={presetOptions}
          onChange={(value) => setPreset("exit", value)}
        />
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground/70">
        {t("timing.hint")}
      </p>
    </PanelSection>
  );
}

function LayerRenameInput({
  defaultValue,
  onDone,
}: {
  defaultValue: string;
  onDone: (value: string | null) => void;
}) {
  const cancelled = useRef(false);
  return (
    <Input
      autoFocus
      defaultValue={defaultValue}
      className="h-6 min-w-0 flex-1 px-1.5 text-xs"
      onFocus={(event) => event.currentTarget.select()}
      onBlur={(event) => {
        const value = event.currentTarget.value;
        if (cancelled.current) {
          cancelled.current = false;
          onDone(null);
          return;
        }
        onDone(value);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          cancelled.current = true;
          event.currentTarget.blur();
        }
      }}
    />
  );
}

export function RightPanel() {
  const { t } = useI18n();
  const scene = useEditor((s) => s.scene);
  const previewSnapshot = useEditor((s) => s.previewSnapshot);
  const editBackdrop = useEditor((s) => s.updateBackdrop);
  const selectedId = useEditor((s) => s.selectedId);
  const selectedKind = useEditor((s) => s.selectedKind);
  const update = useEditor((s) => s.update);
  const select = useEditor((s) => s.select);
  const [tab, setTab] = useState<"design" | "layers">("design");
  const [deviceOpen, setDeviceOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [framePick, setFramePick] = useState<{ key: string; colors: string[] } | null>(null);
  const [pickingFrame, setPickingFrame] = useState(false);
  const customGradients = useSyncExternalStore(
    subscribeCustomPresets,
    getCustomGradientsSnapshot,
    getCustomGradientsServerSnapshot,
  );
  const customMeshes = useSyncExternalStore(
    subscribeCustomPresets,
    getCustomMeshesSnapshot,
    getCustomMeshesServerSnapshot,
  );
  const customSolids = useSyncExternalStore(
    subscribeCustomPresets,
    getCustomSolidsSnapshot,
    getCustomSolidsServerSnapshot,
  );
  const bgInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const designScrollRef = useRef<HTMLDivElement>(null);

  const artboard = scene.artboard;
  const backdrop = useMemo(
    () => backdropOf(previewSnapshot ? applySnapshotToScene(scene, previewSnapshot) : scene),
    [scene, previewSnapshot],
  );
  const selectedShot =
    selectedKind === "shot" ? scene.shots.find((shot) => shot.id === selectedId) : undefined;
  const selectedDevice = selectedShot ? getDevice(selectedShot.device?.id) : undefined;
  const selectedFrameStyle = selectedShot ? frameStyleOf(selectedShot.frame) : "none";
  const palette = useEditor((s) => s.palette);
  const sceneEpoch = useEditor((s) => s.sceneEpoch);
  const shotsKey =
    sceneEpoch + ":" + scene.shots.map((shot) => `${shot.id}:${shot.src.slice(-16)}`).join("|");
  // A pick belongs to the shot set it was sampled from; dropping that set drops the pick.
  const framePalette = framePick?.key === shotsKey ? framePick.colors : [];
  const displayPalette = framePalette.length ? framePalette : palette;
  const selectedAnnotation =
    selectedKind === "annotation"
      ? scene.annotations.find((node) => node.id === selectedId)
      : undefined;

  // The panel swaps between canvas and element properties; start each context at the top.
  const panelTarget = selectedShot?.id ?? selectedAnnotation?.id ?? "canvas";
  useEffect(() => {
    designScrollRef.current?.scrollTo({ top: 0 });
  }, [panelTarget]);

  const layers = orderedLayers(scene);

  const setBackground = (background: Background, history = true) => {
    update((s) => {
      s.artboard.background = background;
    }, { history });
  };

  const saveGradientPreset = () => {
    if (artboard.background.type !== "gradient") return;
    const { from, to, angle } = artboard.background;
    const exists =
      GRADIENT_PRESETS.some((preset) => preset.from === from && preset.to === to) ||
      customGradients.some((preset) => preset.from === from && preset.to === to);
    if (exists) {
      toast(t("panel.presetExists"));
      return;
    }
    saveCustomGradients([...customGradients, { id: uid(), from, to, angle }]);
    toast(t("panel.presetSaved"));
  };

  const saveMeshPreset = () => {
    if (artboard.background.type !== "mesh") return;
    const colors = meshColorsOf(artboard.background);
    const exists =
      MESH_PRESETS.some((preset) => sameColors(preset.colors, colors)) ||
      customMeshes.some((preset) => sameColors(preset.colors, colors));
    if (exists) {
      toast(t("panel.presetExists"));
      return;
    }
    const preset: CustomMeshPreset = { id: uid(), colors };
    saveCustomMeshes([...customMeshes, preset]);
    setBackground({ type: "mesh", preset: preset.id, colors });
    toast(t("panel.presetSaved"));
  };

  const setMeshColor = (index: number, color: string) => {
    if (artboard.background.type !== "mesh") return;
    const colors = meshColorsOf(artboard.background).slice() as [string, string, string];
    colors[index] = color;
    setBackground({ ...artboard.background, colors }, false);
  };

  const saveSolidPreset = () => {
    if (artboard.background.type !== "solid") return;
    const color = artboard.background.color;
    const exists =
      SOLID_PRESETS.some((preset) => preset.toLowerCase() === color.toLowerCase()) ||
      customSolids.some((preset) => preset.color.toLowerCase() === color.toLowerCase());
    if (exists) {
      toast(t("panel.presetExists"));
      return;
    }
    saveCustomSolids([...customSolids, { id: uid(), color }]);
    toast(t("panel.presetSaved"));
  };

  const updateBackdrop = (patch: Partial<BackdropSettings>, history = true) => {
    editBackdrop(patch, { history });
  };

  const applyAutoBackground = () => {
    const colors = framePalette.length ? framePalette : palette;
    if (!colors.length) return;
    const pair = paletteGradient(colors);
    setBackground({ type: "gradient", from: pair.from, to: pair.to, angle: 135 });
  };

  const pickFramePalette = async () => {
    const state = useEditor.getState();
    setPickingFrame(true);
    try {
      const colors = await extractFramePalette(state.scene, state.previewTime ?? 0);
      if (colors.length) {
        setFramePick({ key: shotsKey, colors });
      } else {
        toast(t("panel.framePaletteEmpty"));
      }
    } catch {
      toast(t("panel.framePaletteEmpty"));
    } finally {
      setPickingFrame(false);
    }
  };

  const shuffleBackground = () => {
    if (palette.length >= 2) {
      const pair = paletteRandomPair(palette);
      setBackground({
        type: "gradient",
        from: pair.from,
        to: pair.to,
        angle: Math.random() < 0.5 ? 135 : 165,
      });
      return;
    }
    if (Math.random() < 0.5) {
      const preset = MESH_PRESETS[Math.floor(Math.random() * MESH_PRESETS.length)];
      setBackground({ type: "mesh", preset: preset.id, colors: preset.colors });
    } else {
      const preset = GRADIENT_PRESETS[Math.floor(Math.random() * GRADIENT_PRESETS.length)];
      setBackground({
        type: "gradient",
        from: preset.from,
        to: preset.to,
        angle: preset.angle,
      });
    }
  };

  const removeSelected = () => {
    if (!selectedId) return;
    const id = selectedId;
    update((s) => {
      s.shots = s.shots.filter((shot) => shot.id !== id);
      s.annotations = s.annotations.filter((node) => node.id !== id);
    });
    select(null);
  };

  const patchAnnotation = (id: string, patch: Partial<Annotation>, history = true) => {
    update((s) => {
      const node = s.annotations.find((item) => item.id === id);
      if (node) Object.assign(node, patch);
    }, { history });
  };

  const patchShot = (id: string, patch: Partial<Shot>, history = true) => {
    update((s) => {
      const shot = s.shots.find((item) => item.id === id);
      if (shot) Object.assign(shot, patch);
    }, { history });
  };

  const commitLayerRename = (layer: SceneLayer, raw: string | null) => {
    setRenamingId(null);
    if (raw === null) return;
    const value = raw.trim();
    if (layer.kind === "shot") {
      if (!value || value === layer.shot.name) return;
      patchShot(layer.shot.id, { name: value });
      return;
    }
    const node = layer.annotation;
    const nextName =
      value && value !== annotationContentLabel(node, t) ? value : undefined;
    if ((node.name ?? undefined) === nextName) return;
    update((s) => {
      const target = s.annotations.find((item) => item.id === node.id);
      if (target) target.name = nextName;
    });
  };

  return (
    <aside className="flex h-full w-[320px] shrink-0 flex-col border-l border-border/70 bg-card">
      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as "design" | "layers")}
        className="flex h-full min-h-0 flex-col gap-0"
      >
        <div className="border-b border-border/60 p-2">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="design" className="gap-1.5 text-xs">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {t("tabs.design")}
            </TabsTrigger>
            <TabsTrigger value="layers" className="gap-1.5 text-xs">
              <Layers className="h-3.5 w-3.5" />
              {t("tabs.layers")}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent
          value="design"
          ref={designScrollRef}
          className="m-0 min-h-0 flex-1 overflow-y-auto scroll-pt-12 bg-background px-2"
        >
          <div className="space-y-3 py-2">
          {!selectedShot && !selectedAnnotation ? (
            <>
            <PanelSection title={t("panel.canvas")}>
              <div className="grid grid-cols-3 gap-1.5">
                {ASPECT_PRESETS.map((preset) => {
                  const active =
                    artboard.width === preset.width && artboard.height === preset.height;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        update((s) => resizeArtboard(s, preset.width, preset.height))
                      }
                      className={cn(
                        "flex h-8 items-center justify-center rounded-lg border text-xs transition-colors duration-150 ease-out",
                        active
                          ? "border-primary bg-primary/10 font-medium text-primary"
                          : "border-border text-muted-foreground hover:border-foreground/20 hover:bg-muted/60",
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2.5 flex items-end gap-2">
                <NumberField
                  label={t("panel.width")}
                  value={artboard.width}
                  onCommit={(value) =>
                    update((s) => resizeArtboard(s, value, s.artboard.height))
                  }
                />
                <NumberField
                  label={t("panel.height")}
                  value={artboard.height}
                  onCommit={(value) =>
                    update((s) => resizeArtboard(s, s.artboard.width, value))
                  }
                />
              </div>
              <div className="mt-3">
                <SliderRow
                  label={t("panel.cornerRadius")}
                  animatable
                  value={artboard.radius}
                  min={0}
                  max={80}
                  onChange={(value) => update((s) => void (s.artboard.radius = value))}
                />
              </div>
            </PanelSection>

            <PanelSection
              title={t("panel.background")}
              action={
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="text-[11px] font-medium text-muted-foreground hover:text-foreground"
                    onClick={shuffleBackground}
                  >
                    {t("panel.shuffle")}
                  </button>
                  <button
                    type="button"
                    className="text-[11px] font-medium text-primary hover:text-primary"
                    onClick={() => bgInputRef.current?.click()}
                  >
                    {t("panel.upload")}
                  </button>
                </div>
              }
            >
              <p className="mb-3 text-[10px] leading-relaxed text-muted-foreground">
                {t("panel.backgroundKeyframeHint")}
              </p>
              {scene.shots.length ? (
                <div className="mb-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="shrink-0 text-[11px] font-medium text-muted-foreground">
                      {t("panel.framePalette")}
                    </h3>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={pickFramePalette}
                        disabled={pickingFrame}
                        className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
                      >
                        <Pipette className="h-3 w-3" />
                        {pickingFrame ? t("panel.pickingFrame") : t("panel.pickFrame")}
                      </button>
                      <button
                        type="button"
                        onClick={applyAutoBackground}
                        disabled={!displayPalette.length}
                        className="flex items-center gap-1 text-[11px] font-medium text-primary hover:text-primary disabled:opacity-50"
                      >
                        <Sparkles className="h-3 w-3" />
                        {t("panel.applyPalette")}
                      </button>
                    </div>
                  </div>
                  {displayPalette.length ? (
                    <div className="flex gap-1.5">
                      {displayPalette.map((color) => (
                        <Tooltip key={color}>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              aria-label={t("panel.useColor", { color })}
                              onClick={() => setBackground({ type: "solid", color })}
                              className={cn(
                                "h-8 flex-1 rounded-lg border transition-[border-color,box-shadow] duration-150",
                                artboard.background.type === "solid" &&
                                  artboard.background.color === color
                                  ? "border-primary ring-2 ring-primary/25"
                                  : "border-border hover:border-foreground/20",
                              )}
                              style={{ backgroundColor: color }}
                            />
                          </TooltipTrigger>
                          <TooltipContent>{t("panel.useColor", { color })}</TooltipContent>
                        </Tooltip>
                      ))}
                    </div>
                  ) : null}
                  <p className="text-[10px] leading-relaxed text-muted-foreground/60">
                    {t("panel.framePaletteHint")}
                  </p>
                </div>
              ) : null}
              <h3 className="mb-2 flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                {t("panel.backgroundType")}
                <KeyframeHint discrete />
              </h3>
              <Segmented
                columns={3}
                size="sm"
                value={artboard.background.type}
                options={[
                  { value: "gradient", label: t("panel.gradient") },
                  { value: "solid", label: t("panel.solid") },
                  { value: "mesh", label: t("panel.mesh") },
                  { value: "image", label: t("panel.image") },
                  { value: "none", label: t("panel.transparent") },
                ]}
                onChange={(type) => {
                  if (type === "gradient") {
                    const preset = GRADIENT_PRESETS[0];
                    setBackground({
                      type: "gradient",
                      from: preset.from,
                      to: preset.to,
                      angle: preset.angle,
                    });
                  } else if (type === "solid") {
                    setBackground({ type: "solid", color: "#f4f4f5" });
                  } else if (type === "mesh") {
                    setBackground({
                      type: "mesh",
                      preset: MESH_PRESETS[0].id,
                      colors: MESH_PRESETS[0].colors,
                    });
                  } else if (type === "none") {
                    setBackground({ type: "none" });
                  } else {
                    bgInputRef.current?.click();
                  }
                }}
              />

              {artboard.background.type === "gradient" ? (
                <>
                  <div className="mb-2 mt-3 flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-medium text-muted-foreground">
                      {t("panel.gradientPresets")}
                    </h3>
                    <button
                      type="button"
                      onClick={saveGradientPreset}
                      className="flex items-center gap-1 text-[11px] font-medium text-primary hover:text-primary"
                    >
                      <Plus className="h-3 w-3" />
                      {t("panel.savePreset")}
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {GRADIENT_PRESETS.map((preset) => (
                      <Swatch
                        key={preset.id}
                        background={`linear-gradient(${preset.angle}deg, ${preset.from}, ${preset.to})`}
                        active={
                          artboard.background.type === "gradient" &&
                          artboard.background.from === preset.from &&
                          artboard.background.to === preset.to
                        }
                        onClick={() =>
                          setBackground({
                            type: "gradient",
                            from: preset.from,
                            to: preset.to,
                            angle: preset.angle,
                          })
                        }
                      />
                    ))}
                    {customGradients.map((preset) => (
                      <Swatch
                        key={preset.id}
                        background={`linear-gradient(${preset.angle}deg, ${preset.from}, ${preset.to})`}
                        active={
                          artboard.background.type === "gradient" &&
                          artboard.background.from === preset.from &&
                          artboard.background.to === preset.to
                        }
                        onClick={() =>
                          setBackground({
                            type: "gradient",
                            from: preset.from,
                            to: preset.to,
                            angle: preset.angle,
                          })
                        }
                        onRemove={() =>
                          saveCustomGradients(
                            customGradients.filter((item) => item.id !== preset.id),
                          )
                        }
                        removeLabel={t("panel.removePreset")}
                      />
                    ))}
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <label className="flex min-w-0 flex-1 items-center gap-1.5 text-[11px] text-muted-foreground/70">
                      <span className="flex shrink-0 items-center gap-1">
                        {t("panel.from")}
                        <KeyframeHint />
                      </span>
                      <ColorField
                        value={artboard.background.from}
                        onChange={(color) =>
                          setBackground({ ...artboard.background, from: color } as Background, false)
                        }
                        label={t("panel.from")}
                        className="h-7 flex-1"
                      />
                    </label>
                    <label className="flex min-w-0 flex-1 items-center gap-1.5 text-[11px] text-muted-foreground/70">
                      <span className="flex shrink-0 items-center gap-1">
                        {t("panel.to")}
                        <KeyframeHint />
                      </span>
                      <ColorField
                        value={artboard.background.to}
                        onChange={(color) =>
                          setBackground({ ...artboard.background, to: color } as Background, false)
                        }
                        label={t("panel.to")}
                        className="h-7 flex-1"
                      />
                    </label>
                  </div>
                  <div className="mt-3">
                    <SliderRow
                      label={t("panel.angle")}
                      animatable
                      value={artboard.background.angle}
                      min={0}
                      max={360}
                      suffix="°"
                      onChange={(value) =>
                        setBackground(
                          { ...artboard.background, angle: value } as Background,
                          false,
                        )
                      }
                    />
                  </div>
                </>
              ) : null}

              {artboard.background.type === "solid" ? (
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-medium text-muted-foreground">
                      {t("panel.solidPresets")}
                    </h3>
                    <button
                      type="button"
                      onClick={saveSolidPreset}
                      className="flex items-center gap-1 text-[11px] font-medium text-primary hover:text-primary"
                    >
                      <Plus className="h-3 w-3" />
                      {t("panel.savePreset")}
                    </button>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {SOLID_PRESETS.map((color) => (
                      <Swatch
                        key={color}
                        background={color}
                        active={
                          artboard.background.type === "solid" &&
                          artboard.background.color === color
                        }
                        onClick={() => setBackground({ type: "solid", color })}
                      />
                    ))}
                    {customSolids.map((preset) => (
                      <Swatch
                        key={preset.id}
                        background={preset.color}
                        active={
                          artboard.background.type === "solid" &&
                          artboard.background.color === preset.color
                        }
                        onClick={() => setBackground({ type: "solid", color: preset.color })}
                        onRemove={() =>
                          saveCustomSolids(
                            customSolids.filter((item) => item.id !== preset.id),
                          )
                        }
                        removeLabel={t("panel.removePreset")}
                      />
                    ))}
                  </div>
                  <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground/70">
                    <span className="flex shrink-0 items-center gap-1">
                      {t("common.color")}
                      <KeyframeHint />
                    </span>
                    <ColorField
                      value={artboard.background.color}
                      onChange={(color) => setBackground({ type: "solid", color }, false)}
                      label={t("common.color")}
                      className="h-7 flex-1"
                    />
                  </label>
                </div>
              ) : null}

              {artboard.background.type === "mesh" ? (
                <>
                  <div className="mb-2 mt-3 flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-medium text-muted-foreground">
                      {t("panel.meshPresets")}
                    </h3>
                    <button
                      type="button"
                      onClick={saveMeshPreset}
                      className="flex items-center gap-1 text-[11px] font-medium text-primary hover:text-primary"
                    >
                      <Plus className="h-3 w-3" />
                      {t("panel.savePreset")}
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {MESH_PRESETS.map((preset) => (
                      <Swatch
                        key={preset.id}
                        background={meshCss(preset.id, preset.colors)}
                        active={
                          artboard.background.type === "mesh" &&
                          artboard.background.preset === preset.id &&
                          sameColors(meshColorsOf(artboard.background), preset.colors)
                        }
                        onClick={() =>
                          setBackground({
                            type: "mesh",
                            preset: preset.id,
                            colors: preset.colors,
                          })
                        }
                      />
                    ))}
                    {customMeshes.map((preset) => (
                      <Swatch
                        key={preset.id}
                        background={meshCss(preset.id, preset.colors)}
                        active={
                          artboard.background.type === "mesh" &&
                          artboard.background.preset === preset.id &&
                          sameColors(meshColorsOf(artboard.background), preset.colors)
                        }
                        onClick={() =>
                          setBackground({
                            type: "mesh",
                            preset: preset.id,
                            colors: preset.colors,
                          })
                        }
                        onRemove={() =>
                          saveCustomMeshes(
                            customMeshes.filter((item) => item.id !== preset.id),
                          )
                        }
                        removeLabel={t("panel.removePreset")}
                      />
                    ))}
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {meshColorsOf(artboard.background).map((color, index) => (
                      <label
                        key={index}
                        className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground/70"
                      >
                        <span className="flex shrink-0 items-center gap-1">
                          {t("panel.meshColor", { index: index + 1 })}
                          <KeyframeHint />
                        </span>
                        <ColorField
                          value={color}
                          onChange={(next) => setMeshColor(index, next)}
                          label={t("panel.meshColor", { index: index + 1 })}
                          className="h-7 flex-1"
                        />
                      </label>
                    ))}
                  </div>
                </>
              ) : null}

              {artboard.background.type === "image" ? (
                <div className="mt-3 space-y-2">
                  <h3 className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                    {t("panel.image")}
                    <KeyframeHint discrete />
                  </h3>
                  <div className="flex items-center gap-2">
                    <div
                      className="h-14 w-20 rounded-lg border border-border bg-muted/40 bg-cover bg-center"
                      style={{ backgroundImage: `url(${artboard.background.src})` }}
                    />
                    <div className="flex flex-col gap-1.5">
                      <Btn variant="outline" className="h-8" onClick={() => bgInputRef.current?.click()}>
                        <Upload className="h-3.5 w-3.5" /> {t("common.replace")}
                      </Btn>
                      <Btn
                        variant="ghost"
                        className="h-8 text-xs"
                        onClick={() =>
                          setBackground({
                            type: "gradient",
                            from: GRADIENT_PRESETS[0].from,
                            to: GRADIENT_PRESETS[0].to,
                            angle: GRADIENT_PRESETS[0].angle,
                          })
                        }
                      >
                        {t("common.remove")}
                      </Btn>
                    </div>
                  </div>
                </div>
              ) : null}

              <input
                ref={bgInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  const src = await fileToDataUrl(file);
                  setBackground({ type: "image", src });
                }}
              />
            </PanelSection>

            <PanelSection title={t("panel.backdrop")}>
              <div className="space-y-3">
                <h3 className="text-[11px] font-medium text-muted-foreground">
                  {t("panel.effects")}
                </h3>
                <SliderRow
                  label={t("panel.blur")}
                    animatable
                  value={backdrop.blur}
                  min={0}
                  max={20}
                  onChange={(value) => updateBackdrop({ blur: value })}
                />
                <SliderRow
                  label={t("panel.noise")}
                    animatable
                  value={Math.round(artboard.noise * 100)}
                  min={0}
                  max={60}
                  suffix="%"
                  onChange={(value) =>
                    update((s) => void (s.artboard.noise = value / 100))
                  }
                />
                <SliderRow
                  label={t("panel.saturation")}
                    animatable
                  value={Math.round(backdrop.saturation * 100)}
                  min={0}
                  max={200}
                  step={5}
                  suffix="%"
                  onChange={(value) => updateBackdrop({ saturation: value / 100 })}
                />
                <SliderRow
                  label={t("panel.opacity")}
                    animatable
                  value={Math.round(backdrop.opacity * 100)}
                  min={20}
                  max={100}
                  suffix="%"
                  onChange={(value) => updateBackdrop({ opacity: value / 100 })}
                />
                <SliderRow
                  label={t("panel.vignette")}
                    animatable
                  value={Math.round(backdrop.vignette * 100)}
                  min={0}
                  max={80}
                  suffix="%"
                  onChange={(value) => updateBackdrop({ vignette: value / 100 })}
                />
                <h3 className="flex items-center gap-1 pt-2 text-[11px] font-medium text-muted-foreground">
                  {t("panel.pattern")}
                  <KeyframeHint discrete />
                </h3>
                <Segmented
                  columns={3}
                  size="sm"
                  value={backdrop.pattern}
                  options={[
                    { value: "none", label: t("common.none") },
                    { value: "dots", label: t("panel.dots") },
                    { value: "grid", label: t("panel.grid") },
                    { value: "lines", label: t("panel.lines") },
                    { value: "cross", label: t("panel.cross") },
                  ]}
                  onChange={(pattern) => updateBackdrop({ pattern: pattern as PatternId })}
                />
                {backdrop.pattern !== "none" ? (
                  <>
                    <SliderRow
                      label={t("panel.patternOpacity")}
                    animatable
                      value={Math.round(backdrop.patternOpacity * 100)}
                      min={2}
                      max={40}
                      suffix="%"
                      onChange={(value) => updateBackdrop({ patternOpacity: value / 100 })}
                    />
                    <SliderRow
                      label={t("panel.patternScale")}
                    animatable
                      value={backdrop.patternScale}
                      min={8}
                      max={48}
                      onChange={(value) => updateBackdrop({ patternScale: value })}
                    />
                    <label className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        {t("panel.patternColor")}
                        <KeyframeHint />
                      </span>
                      <ColorField
                        value={backdrop.patternColor}
                        onChange={(color) => updateBackdrop({ patternColor: color })}
                        label={t("panel.patternColor")}
                        className="h-7 w-16"
                      />
                    </label>
                  </>
                ) : null}
                <Toggle
                  label={t("panel.overlayTint")}
                  animatable
                  checked={backdrop.overlayOpacity > 0}
                  onChange={(enabled) =>
                    updateBackdrop({ overlayOpacity: enabled ? 0.12 : 0 })
                  }
                />
                {backdrop.overlayOpacity > 0 ? (
                  <>
                    <SliderRow
                      label={t("panel.overlayOpacity")}
                    animatable
                      value={Math.round(backdrop.overlayOpacity * 100)}
                      min={2}
                      max={50}
                      suffix="%"
                      onChange={(value) => updateBackdrop({ overlayOpacity: value / 100 })}
                    />
                    <label className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        {t("panel.overlayColor")}
                        <KeyframeHint />
                      </span>
                      <ColorField
                        value={backdrop.overlayColor}
                        onChange={(color) => updateBackdrop({ overlayColor: color })}
                        label={t("panel.overlayColor")}
                        className="h-7 w-16"
                      />
                    </label>
                  </>
                ) : null}
                <Toggle
                  label={t("panel.parallax")}
                  animatable
                  discrete
                  checked={backdrop.parallax}
                  onChange={(parallax) => updateBackdrop({ parallax })}
                />
                <p className="text-[11px] leading-relaxed text-muted-foreground/70">
                  {t("panel.parallaxHint")}
                </p>
                <h3 className="flex items-center gap-1 pt-2 text-[11px] font-medium text-muted-foreground">
                  {t("panel.shadowOverlay")}
                  <KeyframeHint discrete />
                </h3>
                <div className="grid grid-cols-3 gap-1.5">
                  {SHADOW_OVERLAYS.map((preset) => {
                    const isNone = preset.id === "none";
                    const active = backdrop.shadowOverlayId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => updateBackdrop({ shadowOverlayId: preset.id })}
                        className={cn(
                          "relative h-14 overflow-hidden rounded-lg border bg-muted transition-[border-color,box-shadow] duration-150",
                          active
                            ? "border-primary ring-2 ring-primary/25"
                            : "border-border hover:border-foreground/20",
                        )}
                      >
                        {isNone ? (
                          <Ban className="absolute left-1/2 top-2.5 h-4 w-4 -translate-x-1/2 text-muted-foreground/50" />
                        ) : (
                          <span
                            className="absolute inset-0"
                            style={{
                              backgroundImage: `url(${shadowOverlayDataUrl(preset.id)})`,
                              backgroundSize: "cover",
                            }}
                          />
                        )}
                        <span className="absolute inset-x-0 bottom-0 bg-card/80 py-0.5 text-[9px] font-medium text-muted-foreground">
                          {isNone
                            ? t("common.none")
                            : t(`overlay.${preset.id}` as MessageKey)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {backdrop.shadowOverlayId !== "none" ? (
                  <>
                    <SliderRow
                      label={t("panel.shadowOverlayOpacity")}
                      animatable
                      value={Math.round(backdrop.shadowOverlayOpacity * 100)}
                      min={5}
                      max={80}
                      suffix="%"
                      onChange={(value) =>
                        updateBackdrop({ shadowOverlayOpacity: value / 100 })
                      }
                    />
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      {t("panel.shadowOverlayMode")}
                      <KeyframeHint discrete />
                    </div>
                    <Segmented
                      columns={2}
                      size="sm"
                      value={backdrop.shadowOverlayMode}
                      options={[
                        { value: "overlay", label: t("panel.overlay") },
                        { value: "underlay", label: t("panel.underlay") },
                      ]}
                      onChange={(mode) =>
                        updateBackdrop({
                          shadowOverlayMode: mode as "overlay" | "underlay",
                        })
                      }
                    />
                  </>
                ) : null}
              </div>
            </PanelSection>
            </>
          ) : null}

            {selectedShot ? (
              <PanelSection
                title={t("shot.title")}
                action={
                  <Btn variant="ghost" className="h-6 px-1.5 text-[11px]" onClick={removeSelected}>
                    <Trash2 className="h-3 w-3" /> {t("common.remove")}
                  </Btn>
                }
              >
                <h3 className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                  {t("shot.frame")}
                </h3>
                <ToggleGroup
                  type="single"
                  value={selectedFrameStyle}
                  onValueChange={(value) => {
                    if (!value) return;
                    const style = value as FrameStyle;
                    const dark = selectedShot.frame.endsWith("-dark");
                    update((s) => {
                      const shot = s.shots.find((item) => item.id === selectedShot.id);
                      if (!shot) return;
                      shot.device = undefined;
                      shot.frame = frameKindOf(style, dark);
                    });
                  }}
                  className="grid w-full grid-cols-3 gap-1.5"
                >
                  {FRAME_STYLES.map((item) => (
                    <ToggleGroupItem
                      key={item.id}
                      value={item.id}
                      title={t(item.hint)}
                      className="h-8 rounded-lg border border-border bg-card text-xs font-normal text-muted-foreground shadow-none hover:border-foreground/20 hover:bg-muted/60 data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:font-medium data-[state=on]:text-primary"
                    >
                      {t(item.label)}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                {selectedFrameStyle !== "none" ? (
                  <div className="mt-2">
                    <Segmented
                      columns={2}
                      size="sm"
                      value={selectedShot.frame.endsWith("-dark") ? "dark" : "light"}
                      options={[
                        { value: "light", label: t("shot.frameLight") },
                        { value: "dark", label: t("shot.frameDark") },
                      ]}
                      onChange={(tone) => {
                        update((s) => {
                          const shot = s.shots.find((item) => item.id === selectedShot.id);
                          if (!shot) return;
                          shot.device = undefined;
                          shot.frame = frameKindOf(selectedFrameStyle, tone === "dark");
                        });
                      }}
                    />
                  </div>
                ) : null}
                {selectedFrameStyle === "chrome" ? (
                  <div className="mt-2 space-y-2">
                    <FrameTextInput
                      label={t("shot.frameTabTitle")}
                      value={selectedShot.frameTitle ?? ""}
                      placeholder={selectedShot.name}
                      onCommit={(value) =>
                        update((s) => {
                          const shot = s.shots.find((item) => item.id === selectedShot.id);
                          if (!shot) return;
                          shot.frameTitle = value.trim() || undefined;
                        })
                      }
                    />
                    <FrameTextInput
                      label={t("shot.frameUrl")}
                      value={selectedShot.frameUrl ?? ""}
                      placeholder="carpeshot.app"
                      onCommit={(value) =>
                        update((s) => {
                          const shot = s.shots.find((item) => item.id === selectedShot.id);
                          if (!shot) return;
                          shot.frameUrl = value.trim() || undefined;
                        })
                      }
                    />
                  </div>
                ) : selectedFrameStyle !== "none" ? (
                  <div className="mt-2">
                    <FrameTextInput
                      label={t("shot.frameWindowTitle")}
                      value={selectedShot.frameTitle ?? ""}
                      placeholder={selectedShot.name}
                      onCommit={(value) =>
                        update((s) => {
                          const shot = s.shots.find((item) => item.id === selectedShot.id);
                          if (!shot) return;
                          shot.frameTitle = value.trim() || undefined;
                        })
                      }
                    />
                  </div>
                ) : null}
                {selectedDevice ? (
                  <div className="mt-3 space-y-2.5 rounded-lg border border-border p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-foreground/90">
                        {selectedDevice.name}
                      </span>
                      <button
                        type="button"
                        className="text-[11px] font-medium text-primary hover:text-primary"
                        onClick={() => setDeviceOpen(true)}
                      >
                        {t("shot.deviceChange")}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedDevice.colors.map((color) => (
                        <Tooltip key={color.name}>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              aria-label={color.name}
                              onClick={() =>
                                update((s) => {
                                  const shot = s.shots.find((item) => item.id === selectedShot.id);
                                  if (shot?.device) shot.device.color = color.value;
                                })
                              }
                          className={cn(
                            "h-6 w-6 rounded-full border transition-transform duration-150 ease-out hover:scale-110",
                            selectedShot.device?.color === color.value
                              ? "border-primary ring-2 ring-primary/25"
                              : "border-foreground/20",
                          )}
                          style={{ backgroundColor: color.value }}
                            />
                          </TooltipTrigger>
                          <TooltipContent>{color.name}</TooltipContent>
                        </Tooltip>
                      ))}
                    </div>
                    <Segmented
                      columns={2}
                      size="sm"
                      value={selectedShot.device?.orientation ?? "portrait"}
                      options={[
                        { value: "portrait", label: t("shot.portrait") },
                        { value: "landscape", label: t("shot.landscape") },
                      ]}
                      onChange={(orientation) =>
                        update((s) => {
                          const shot = s.shots.find((item) => item.id === selectedShot.id);
                          if (!shot) return;
                          applyDeviceShape(shot, selectedDevice, orientation);
                          fitShots(s);
                        })
                      }
                    />
                  </div>
                ) : null}
                <DeviceDialog
                  open={deviceOpen}
                  onClose={() => setDeviceOpen(false)}
                  shotId={selectedShot.id}
                />
                {selectedShot.video ? (
                  <div className="mt-3 rounded-lg bg-muted/40 px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
                    {t("shot.videoNote")}
                  </div>
                ) : null}
                <BorderControls
                  key={selectedShot.id}
                  radius={selectedShot.radius}
                  onPatch={(patch, history) => patchShot(selectedShot.id, patch, history)}
                />
                <div className="mt-3 space-y-3">
                  <SliderRow
                    label={t("shot.rotation")}
                    animatable
                    value={selectedShot.rotation ?? 0}
                    min={-45}
                    max={45}
                    suffix="°"
                    onChange={(value) => patchShot(selectedShot.id, { rotation: value }, false)}
                  />
                  <SliderRow
                    label={t("shot.zoom")}
                    animatable
                    value={Math.round((selectedShot.zoom ?? 1) * 100)}
                    min={40}
                    max={200}
                    step={5}
                    suffix="%"
                    onChange={(value) => patchShot(selectedShot.id, { zoom: value / 100 }, false)}
                  />
                  <SliderRow
                    label={t("panel.opacity")}
                    animatable
                    value={Math.round((selectedShot.opacity ?? 1) * 100)}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(value) => patchShot(selectedShot.id, { opacity: value / 100 }, false)}
                  />
                  {!selectedShot.device ? (
                    <TiltPad
                      key={`tilt:${selectedShot.id}`}
                      rx={selectedShot.tilt?.rx ?? 0}
                      ry={selectedShot.tilt?.ry ?? 0}
                      onChange={(rx, ry) =>
                        patchShot(
                          selectedShot.id,
                          {
                            tilt:
                              Math.abs(rx) < 0.01 && Math.abs(ry) < 0.01
                                ? undefined
                                : { rx, ry },
                          },
                          false,
                        )
                      }
                      onReset={() => patchShot(selectedShot.id, { tilt: undefined })}
                    />
                  ) : (
                    <p className="text-[11px] leading-relaxed text-muted-foreground/70">
                      {t("shot.tiltNote")}
                    </p>
                  )}
                  <ShadowControls
                    key={selectedShot.id}
                    shadow={selectedShot.shadow}
                    onPatch={(patch, history) => patchShot(selectedShot.id, patch, history)}
                  />
                  <div className="flex gap-1.5">
                    <Btn
                      variant="outline"
                      className="h-8 flex-1 text-xs"
                      onClick={() => replaceInputRef.current?.click()}
                    >
                      {selectedShot.video ? t("shot.replaceVideo") : t("shot.replaceImage")}
                    </Btn>
                    <Btn
                      variant="outline"
                      className="h-8 flex-1 text-xs"
                      onClick={() => patchShot(selectedShot.id, { visible: !selectedShot.visible })}
                    >
                      {selectedShot.visible ? t("common.hide") : t("common.show")}
                    </Btn>
                  </div>
                </div>
                <input
                  ref={replaceInputRef}
                  type="file"
                  accept={selectedShot.video ? "video/*" : "image/*"}
                  className="hidden"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    if (selectedShot.video) {
                      if (file.size > 30 * 1024 * 1024) {
                        toast(t("toast.videoLimited"));
                        return;
                      }
                      try {
                        const src = await fileToDataUrl(file);
                        const info = await loadVideoInfo(src);
                        const height = Math.round(
                          (selectedShot.width * info.height) / Math.max(1, info.width),
                        );
                        patchShot(selectedShot.id, {
                          src: info.poster,
                          height,
                          name: baseName(file.name),
                          video: { src, aspect: info.width / info.height, duration: info.duration },
                        });
                        update((s) => extendTimelineForMaterials(s), { history: false });
                      } catch {
                        toast(t("toast.couldNotRead", { name: file.name }));
                      }
                      return;
                    }
                    const src = await fileToDataUrl(file);
                    const natural = await imageSize(src);
                    const height = Math.round(
                      (selectedShot.width * natural.height) / Math.max(1, natural.width),
                    );
                    patchShot(selectedShot.id, { src, height, name: file.name });
                  }}
                />
              </PanelSection>
            ) : null}

            {selectedShot ? (
              <TimingSection
                timing={selectedShot.timing}
                duration={scene.timeline?.duration ?? 5}
                onPatch={(timing) => patchShot(selectedShot.id, { timing })}
              />
            ) : null}

            {selectedAnnotation ? (
              <PanelSection
                title={selectedAnnotation.type === "code" ? t("annotation.codeBlock") : selectedAnnotation.type === "text" ? t("annotation.text") : selectedAnnotation.type === "social" ? t("annotation.postCard") : t("annotation.shape")}
                action={
                  <Btn variant="ghost" className="h-6 px-1.5 text-[11px]" onClick={removeSelected}>
                    <Trash2 className="h-3 w-3" /> {t("common.remove")}
                  </Btn>
                }
              >
                <div className="mb-3 space-y-3">
                  <SliderRow
                    label={t("shot.rotation")}
                    animatable
                    value={selectedAnnotation.rotation ?? 0}
                    min={-180}
                    max={180}
                    suffix="°"
                    onChange={(value) =>
                      patchAnnotation(selectedAnnotation.id, { rotation: value })
                    }
                  />
                  <SliderRow
                    label={t("panel.opacity")}
                    animatable
                    value={Math.round((selectedAnnotation.opacity ?? 1) * 100)}
                    min={0}
                    max={100}
                    suffix="%"
                    onChange={(value) =>
                      patchAnnotation(selectedAnnotation.id, { opacity: value / 100 }, false)
                    }
                  />
                </div>
                {selectedAnnotation.type === "text" ? (
                  <div className="space-y-3">
                    <Segmented
                      columns={4}
                      size="sm"
                      value={fontIdOf(TEXT_FONTS, selectedAnnotation.fontFamily, "inter")}
                      options={TEXT_FONTS.map((font) => ({
                        value: font.id,
                        label: font.label,
                      }))}
                      onChange={(id) =>
                        patchAnnotation(selectedAnnotation.id, {
                          fontFamily: fontStack(TEXT_FONTS, id),
                        })
                      }
                    />
                    <SliderRow
                      label={t("text.size")}
                    animatable
                      value={selectedAnnotation.fontSize}
                      min={10}
                      max={200}
                      onChange={(value) =>
                        patchAnnotation(selectedAnnotation.id, { fontSize: value })
                      }
                    />
                    <Segmented
                      columns={3}
                      size="sm"
                      value={
                        selectedAnnotation.fontWeight >= 700
                          ? "bold"
                          : selectedAnnotation.fontWeight >= 500
                            ? "medium"
                            : "regular"
                      }
                      options={[
                        { value: "regular", label: t("text.regular") },
                        { value: "medium", label: t("shot.intensityMedium") },
                        { value: "bold", label: t("text.bold") },
                      ]}
                      onChange={(value) =>
                        patchAnnotation(selectedAnnotation.id, {
                          fontWeight: value === "bold" ? 700 : value === "medium" ? 500 : 400,
                        })
                      }
                    />
                    <Segmented
                      columns={3}
                      size="sm"
                      value={selectedAnnotation.align}
                      options={[
                        { value: "left", label: t("text.left") },
                        { value: "center", label: t("text.center") },
                        { value: "right", label: t("text.right") },
                      ]}
                      onChange={(value) =>
                        patchAnnotation(selectedAnnotation.id, { align: value })
                      }
                    />
                    <label className="flex items-center justify-between text-xs text-muted-foreground">
                      {t("common.color")}
                      <ColorField
                        value={selectedAnnotation.color}
                        onChange={(color) =>
                          patchAnnotation(selectedAnnotation.id, { color })
                        }
                        label={t("common.color")}
                        className="h-7 w-16"
                      />
                    </label>
                    <TiltPad
                      key={selectedAnnotation.id}
                      rx={selectedAnnotation.tilt?.rx ?? 0}
                      ry={selectedAnnotation.tilt?.ry ?? 0}
                      onChange={(rx, ry) =>
                        patchAnnotation(
                          selectedAnnotation.id,
                          {
                            tilt:
                              Math.abs(rx) < 0.01 && Math.abs(ry) < 0.01
                                ? undefined
                                : { rx, ry },
                          },
                          false,
                        )
                      }
                      onReset={() =>
                        patchAnnotation(selectedAnnotation.id, { tilt: undefined }, false)
                      }
                    />
                  </div>
                ) : null}

                {selectedAnnotation.type === "code" ? (
                  <div className="space-y-3">
                    <Segmented
                      columns={2}
                      size="sm"
                      value={fontIdOf(CODE_FONTS, selectedAnnotation.fontFamily, "jetbrains")}
                      options={CODE_FONTS.map((font) => ({
                        value: font.id,
                        label: font.label,
                      }))}
                      onChange={(id) =>
                        patchAnnotation(selectedAnnotation.id, {
                          fontFamily: fontStack(CODE_FONTS, id),
                        })
                      }
                    />
                    <SliderRow
                      label={t("code.fontSize")}
                    animatable
                      value={selectedAnnotation.fontSize}
                      min={10}
                      max={40}
                      onChange={(value) =>
                        patchAnnotation(selectedAnnotation.id, { fontSize: value })
                      }
                    />
                    <Segmented
                      columns={2}
                      size="sm"
                      value={themeIdOf(selectedAnnotation.theme)}
                      options={CODE_THEME_OPTIONS.map((option) => ({
                        value: option.id,
                        label: option.label,
                      }))}
                      onChange={(value) =>
                        patchAnnotation(selectedAnnotation.id, { theme: value })
                      }
                    />
                    <Toggle
                      label={t("code.lineNumbers")}
                      checked={Boolean(selectedAnnotation.showLineNumbers)}
                      onChange={(showLineNumbers) =>
                        patchAnnotation(selectedAnnotation.id, { showLineNumbers })
                      }
                    />
                    <Toggle
                      label={t("code.diff")}
                      checked={Boolean(selectedAnnotation.diff)}
                      onChange={(diff) => patchAnnotation(selectedAnnotation.id, { diff })}
                    />
                    <label className="block">
                      <span className="mb-1 block text-[11px] text-muted-foreground/70">{t("code.language")}</span>
                      <Input
                        value={selectedAnnotation.language}
                        onChange={(event) =>
                          patchAnnotation(selectedAnnotation.id, {
                            language: event.target.value,
                          })
                        }
                      />
                    </label>
                    <p className="text-[11px] leading-relaxed text-muted-foreground/70">
                      {t("code.editHint")}
                    </p>
                  </div>
                ) : null}

                {selectedAnnotation.type === "rect" || selectedAnnotation.type === "ellipse" ? (
                  <div className="space-y-3">
                    <label className="flex items-center justify-between text-xs text-muted-foreground">
                      {t("common.color")}
                      <ColorField
                        value={selectedAnnotation.color}
                        onChange={(color) =>
                          patchAnnotation(selectedAnnotation.id, { color })
                        }
                        label={t("common.color")}
                        className="h-7 w-16"
                      />
                    </label>
                    <SliderRow
                      label={t("shape.strokeWidth")}
                    animatable
                      value={selectedAnnotation.strokeWidth}
                      min={1}
                      max={24}
                      onChange={(value) =>
                        patchAnnotation(selectedAnnotation.id, { strokeWidth: value })
                      }
                    />
                    <Toggle
                      label={t("shape.filled")}
                      checked={selectedAnnotation.filled}
                      onChange={(filled) =>
                        patchAnnotation(selectedAnnotation.id, { filled })
                      }
                    />
                  </div>
                ) : null}

                {selectedAnnotation.type === "arrow" || selectedAnnotation.type === "draw" ? (
                  <div className="space-y-3">
                    <label className="flex items-center justify-between text-xs text-muted-foreground">
                      {t("common.color")}
                      <ColorField
                        value={selectedAnnotation.color}
                        onChange={(color) =>
                          patchAnnotation(selectedAnnotation.id, { color })
                        }
                        label={t("common.color")}
                        className="h-7 w-16"
                      />
                    </label>
                    <SliderRow
                      label={t("shape.strokeWidth")}
                    animatable
                      value={selectedAnnotation.strokeWidth}
                      min={1}
                      max={30}
                      onChange={(value) =>
                        patchAnnotation(selectedAnnotation.id, { strokeWidth: value })
                      }
                    />
                  </div>
                ) : null}

                {selectedAnnotation.type === "social" ? (
                  <div className="space-y-3">
                    <Segmented
                      columns={2}
                      size="sm"
                      value={selectedAnnotation.theme}
                      options={[
                        { value: "light", label: t("social.light") },
                        { value: "dark", label: t("social.dark") },
                      ]}
                      onChange={(theme) =>
                        patchAnnotation(selectedAnnotation.id, { theme })
                      }
                    />
                    <SliderRow
                      label={t("social.width")}
                    animatable
                      value={selectedAnnotation.width}
                      min={280}
                      max={Math.max(560, Math.round(scene.artboard.width * 0.9))}
                      step={10}
                      onChange={(width) =>
                        patchAnnotation(selectedAnnotation.id, { width })
                      }
                    />
                    <p className="text-[11px] leading-relaxed text-muted-foreground/70">
                      {t("social.hint", { platform: selectedAnnotation.platform === "x" ? "X" : "Bluesky" })}
                    </p>
                  </div>
                ) : null}

                {selectedAnnotation.type === "redaction" ? (
                  <div className="space-y-3">
                    <Segmented
                      columns={2}
                      size="sm"
                      value={selectedAnnotation.mode}
                      options={[
                        { value: "blur", label: t("redaction.blur") },
                        { value: "pixelate", label: t("redaction.pixelate") },
                      ]}
                      onChange={(value) =>
                        patchAnnotation(selectedAnnotation.id, { mode: value })
                      }
                    />
                    <SliderRow
                      label={t("redaction.strength")}
                    animatable
                      value={selectedAnnotation.strength}
                      min={2}
                      max={48}
                      onChange={(value) =>
                        patchAnnotation(selectedAnnotation.id, { strength: value })
                      }
                    />
                    <p className="text-[11px] leading-relaxed text-muted-foreground/70">
                      Redaction samples the screenshot underneath — ideal for hiding emails,
                      tokens, and IDs.
                    </p>
                  </div>
                ) : null}
              </PanelSection>
            ) : null}

            {selectedAnnotation ? (
              <TimingSection
                timing={selectedAnnotation.timing}
                duration={scene.timeline?.duration ?? 5}
                onPatch={(timing) => patchAnnotation(selectedAnnotation.id, { timing })}
              />
            ) : null}
          </div>
        </TabsContent>

        <TabsContent value="layers" className="m-0 min-h-0 flex-1 overflow-y-auto scroll-pt-12 bg-background px-2">
          <div className="py-2">
            <ul className="pb-2">
              <li
                className={cn(
                  "mx-2 flex items-center gap-1.5 rounded-lg px-1.5 py-1.5",
                  !selectedShot && !selectedAnnotation ? "bg-primary/10" : "hover:bg-muted/60",
                )}
              >
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  onClick={() => select(null)}
                >
                  <Frame className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
                  <span className="truncate text-xs text-foreground/90">{t("panel.canvas")}</span>
                </button>
              </li>
            </ul>
            <PanelSection title={t("tabs.layers")}>
              {layers.length === 0 ? (
                <p className="text-xs text-muted-foreground/70">{t("layers.empty")}</p>
              ) : (
                <ul className="space-y-1">
                  {[...layers].reverse().map((layer) => {
                    const shot = layer.kind === "shot" ? layer.shot : undefined;
                    const node = layer.kind === "annotation" ? layer.annotation : undefined;
                    const label = layerLabel(layer, t);
                    const visible = shot ? shot.visible : node ? node.visible !== false : true;
                    let Icon = ImageIcon;
                    if (node) {
                      Icon =
                        node.type === "text"
                          ? TypeIcon
                          : node.type === "code"
                            ? Code2
                            : node.type === "social"
                              ? MessageSquare
                              : node.type === "rect"
                                ? Square
                                : node.type === "ellipse"
                                  ? Circle
                                  : node.type === "arrow"
                                    ? ArrowUpRight
                                    : node.type === "draw"
                                      ? Pencil
                                      : node.mode === "blur"
                                        ? Blend
                                        : Grid3X3;
                    }
                    return (
                      <li
                        key={layer.id}
                        className={cn(
                          "flex items-center gap-1.5 rounded-lg px-1.5 py-1.5",
                          selectedId === layer.id ? "bg-primary/10" : "hover:bg-muted/60",
                        )}
                      >
                        {renamingId === layer.id ? (
                          <LayerRenameInput
                            defaultValue={label}
                            onDone={(value) => commitLayerRename(layer, value)}
                          />
                        ) : (
                          <button
                            type="button"
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            title={t("layers.renameHint")}
                            onClick={() => select(layer.id, layer.kind)}
                            onDoubleClick={() => setRenamingId(layer.id)}
                          >
                            <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
                            <span className="truncate text-xs text-foreground/90">{label}</span>
                          </button>
                        )}
                        <IconBtn
                          label={visible ? t("common.hide") : t("common.show")}
                          className="h-6 w-6"
                          onClick={() => {
                            if (shot) patchShot(shot.id, { visible: !shot.visible });
                            else if (node) patchAnnotation(node.id, { visible: node.visible === false });
                          }}
                        >
                          {visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        </IconBtn>
                        <IconBtn
                          label={t("layers.bringForward")}
                          className="h-6 w-6"
                          onClick={() => update((s) => moveLayer(s, layer.id, 1))}
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </IconBtn>
                        <IconBtn
                          label={t("layers.sendBackward")}
                          className="h-6 w-6"
                          onClick={() => update((s) => moveLayer(s, layer.id, -1))}
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </IconBtn>
                        <IconBtn
                          label={t("common.delete")}
                          className="h-6 w-6 hover:text-destructive"
                          onClick={() => {
                            update((s) => {
                              s.shots = s.shots.filter((item) => item.id !== layer.id);
                              s.annotations = s.annotations.filter((item) => item.id !== layer.id);
                            });
                            if (selectedId === layer.id) select(null);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </IconBtn>
                      </li>
                    );
                  })}
                </ul>
              )}
            </PanelSection>
          </div>
        </TabsContent>
      </Tabs>
    </aside>
  );
}
