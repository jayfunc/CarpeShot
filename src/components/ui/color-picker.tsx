"use client";

import { useRef, useState } from "react";
import { Pipette } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface HSV {
  h: number;
  s: number;
  v: number;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function parseHex(value: string): RGB | null {
  let hex = value.trim().replace(/^#/, "");
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((char) => char + char)
      .join("");
  }
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
  };
}

function toHex({ r, g, b }: RGB): string {
  const part = (value: number) =>
    Math.round(Math.min(255, Math.max(0, value)))
      .toString(16)
      .padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

function rgbToHsv({ r, g, b }: RGB): HSV {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  let h = 0;
  if (delta > 0) {
    if (max === rn) h = ((gn - bn) / delta) % 6;
    else if (max === gn) h = (bn - rn) / delta + 2;
    else h = (rn - gn) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : delta / max, v: max };
}

function hsvToRgb({ h, s, v }: HSV): RGB {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let rgb: [number, number, number];
  if (h < 60) rgb = [c, x, 0];
  else if (h < 120) rgb = [x, c, 0];
  else if (h < 180) rgb = [0, c, x];
  else if (h < 240) rgb = [0, x, c];
  else if (h < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return { r: (rgb[0] + m) * 255, g: (rgb[1] + m) * 255, b: (rgb[2] + m) * 255 };
}

function hsvToHex(hsv: HSV): string {
  return toHex(hsvToRgb(hsv));
}

function ColorPickerBody({
  value,
  onChange,
}: {
  value: string;
  onChange: (color: string) => void;
}) {
  const { t } = useI18n();
  const [hsv, setHsv] = useState<HSV>(() => {
    const rgb = parseHex(value);
    return rgb ? rgbToHsv(rgb) : { h: 0, s: 0, v: 1 };
  });
  const [text, setText] = useState(value.toUpperCase());
  const [lastValue, setLastValue] = useState(value);
  const [canPick] = useState(() => typeof window !== "undefined" && "EyeDropper" in window);
  const svRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<"sv" | "hue" | null>(null);

  if (value !== lastValue) {
    setLastValue(value);
    const rgb = parseHex(value);
    if (rgb && hsvToHex(hsv).toLowerCase() !== toHex(rgb).toLowerCase()) {
      setHsv(rgbToHsv(rgb));
    }
    setText(value.toUpperCase());
  }

  const apply = (next: HSV) => {
    setHsv(next);
    const hex = hsvToHex(next);
    setText(hex.toUpperCase());
    onChange(hex);
  };

  const positionOnSv = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    apply({
      ...hsv,
      s: clamp01((event.clientX - rect.left) / rect.width),
      v: 1 - clamp01((event.clientY - rect.top) / rect.height),
    });
  };

  const positionOnHue = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    apply({ ...hsv, h: clamp01((event.clientX - rect.left) / rect.width) * 360 });
  };

  const handleHex = (raw: string) => {
    setText(raw.toUpperCase());
    const rgb = parseHex(raw);
    if (!rgb) return;
    setHsv(rgbToHsv(rgb));
    onChange(toHex(rgb));
  };

  const pickFromScreen = async () => {
    type EyeDropperConstructor = new () => {
      open: () => Promise<{ sRGBHex: string }>;
    };
    const Constructor = (window as unknown as { EyeDropper?: EyeDropperConstructor })
      .EyeDropper;
    if (!Constructor) return;
    try {
      const { sRGBHex } = await new Constructor().open();
      const rgb = parseHex(sRGBHex);
      if (!rgb) return;
      setHsv(rgbToHsv(rgb));
      setText(toHex(rgb).toUpperCase());
      onChange(toHex(rgb));
    } catch {
      // picking was cancelled
    }
  };

  const hueColor = `hsl(${hsv.h} 100% 50%)`;
  const currentHex = hsvToHex(hsv);

  return (
    <div className="space-y-3">
      <div
        ref={svRef}
        className="relative h-32 w-full cursor-crosshair touch-none overflow-hidden rounded-lg ring-1 ring-black/10"
        style={{ backgroundColor: hueColor }}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          dragRef.current = "sv";
          positionOnSv(event);
        }}
        onPointerMove={(event) => {
          if (dragRef.current === "sv") positionOnSv(event);
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#ffffff,transparent),linear-gradient(to_top,#000000,transparent)]" />
        <span
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.35)]"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
        />
      </div>

      <div
        ref={hueRef}
        className="relative h-3 w-full cursor-pointer touch-none rounded-full"
        style={{
          background:
            "linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)",
        }}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          dragRef.current = "hue";
          positionOnHue(event);
        }}
        onPointerMove={(event) => {
          if (dragRef.current === "hue") positionOnHue(event);
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
      >
        <span
          className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.35)]"
          style={{ left: `${(hsv.h / 360) * 100}%` }}
        />
      </div>

      <div className="flex items-center gap-2">
        <span
          className="h-8 w-8 shrink-0 rounded-md ring-1 ring-black/10"
          style={{ backgroundColor: currentHex }}
        />
        <Input
          value={text}
          onChange={(event) => handleHex(event.target.value)}
          onBlur={() => setText(currentHex.toUpperCase())}
          spellCheck={false}
          aria-label={t("color.hex")}
          className="h-8 flex-1 font-mono text-xs uppercase"
        />
        {canPick ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={pickFromScreen}
                aria-label={t("color.pick")}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Pipette className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>{t("color.pick")}</TooltipContent>
          </Tooltip>
        ) : null}
      </div>
    </div>
  );
}

export function ColorField({
  value,
  onChange,
  label,
  className,
}: {
  value: string;
  onChange: (color: string) => void;
  label?: string;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label ?? t("common.color")}
          className={cn(
            "h-7 overflow-hidden rounded-md border border-border bg-card p-0.5 transition-[box-shadow,border-color] duration-150 hover:border-foreground/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 data-[state=open]:border-primary data-[state=open]:ring-2 data-[state=open]:ring-primary/25",
            className,
          )}
        >
          <span
            className="block h-full w-full rounded-[4px] ring-1 ring-black/10"
            style={{ backgroundColor: value }}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-60 p-3">
        <ColorPickerBody value={value} onChange={onChange} />
      </PopoverContent>
    </Popover>
  );
}
