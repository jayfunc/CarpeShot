"use client";

import { useMemo } from "react";
import { Image as KImage, Rect } from "react-konva";
import type { Artboard, BackdropSettings } from "@/lib/scene/types";
import { useImage } from "@/lib/useImage";
import { coverRect } from "@/lib/utils";
import { meshDataUrl } from "@/lib/mesh";
import { patternCanvas } from "@/lib/patterns";
import {
  BACKDROP_PARALLAX_LIMIT,
  SHADOW_OVERLAY_TILE,
  filterBackdropImage,
  shadowOverlayCanvas,
} from "@/lib/backdrop";

let noiseCache: string | null = null;

function noiseDataUrl(): string {
  if (noiseCache) return noiseCache;
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const data = ctx.createImageData(160, 160);
    for (let i = 0; i < data.data.length; i += 4) {
      const value = Math.random() * 255;
      data.data[i] = value;
      data.data[i + 1] = value;
      data.data[i + 2] = value;
      data.data[i + 3] = 255;
    }
    ctx.putImageData(data, 0, 0);
    noiseCache = canvas.toDataURL("image/png");
  }
  return noiseCache ?? "";
}

export function ArtboardBackground({
  artboard,
  backdrop,
  offset = { x: 0, y: 0 },
}: {
  artboard: Artboard;
  backdrop?: BackdropSettings;
  offset?: { x: number; y: number };
}) {
  const background = artboard.background;
  const meshSrc = useMemo(
    () =>
      background.type === "mesh"
        ? meshDataUrl(background.preset, background.colors)
        : undefined,
    [background],
  );
  const bgImage = useImage(
    background.type === "image" ? background.src : meshSrc,
  );
  const noise = useMemo(() => (artboard.noise > 0 ? noiseDataUrl() : ""), [artboard.noise]);
  const noiseImage = useImage(noise || undefined);
  const backdropSrc =
    background.type === "image" ? background.src : background.type === "mesh" ? meshSrc : "";
  const processed = useMemo(() => {
    if (!bgImage || !backdropSrc) return bgImage;
    return filterBackdropImage(
      backdropSrc,
      bgImage,
      backdrop?.blur ?? 0,
      backdrop?.saturation ?? 1,
    );
  }, [bgImage, backdropSrc, backdrop?.blur, backdrop?.saturation]);
  const patternId = backdrop?.pattern ?? "none";
  const patternColor = backdrop?.patternColor ?? "#ffffff";
  const patternImage = useMemo(
    () => patternCanvas(patternId, patternColor),
    [patternId, patternColor],
  );
  const overlayId = backdrop?.shadowOverlayId ?? "none";
  const overlayMode = backdrop?.shadowOverlayMode ?? "overlay";
  const shadowOverlayImage = useMemo(
    () => overlayMode === "underlay" ? shadowOverlayCanvas(overlayId) : undefined,
    [overlayId, overlayMode],
  );

  let fillProps: Record<string, unknown> = { fill: "#f4f4f5" };
  if (background.type === "solid") {
    fillProps = { fill: background.color };
  } else if (background.type === "gradient") {
    const rad = ((background.angle - 90) * Math.PI) / 180;
    const cx = artboard.width / 2 + offset.x;
    const cy = artboard.height / 2 + offset.y;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const half = (Math.abs(artboard.width * dx) + Math.abs(artboard.height * dy)) / 2;
    fillProps = {
      fillLinearGradientStartPoint: { x: cx - dx * half, y: cy - dy * half },
      fillLinearGradientEndPoint: { x: cx + dx * half, y: cy + dy * half },
      fillLinearGradientColorStops: [0, background.from, 1, background.to],
    };
  } else if (background.type === "mesh" || background.type === "image") {
    fillProps = { fill: "#e9e9ee" };
  } else if (background.type === "none") {
    fillProps = { fill: undefined, listening: false };
  }

  const overscan = backdrop?.parallax ? 1 + 2 * (BACKDROP_PARALLAX_LIMIT + 0.01) : 1;
  const cover =
    processed && (background.type === "image" || background.type === "mesh")
      ? coverRect(
          processed.width,
          processed.height,
          artboard.width * overscan,
          artboard.height * overscan,
        )
      : null;

  return (
    <>
      {background.type !== "none" ? (
        <Rect
          name="artboard-bg"
          width={artboard.width}
          height={artboard.height}
          cornerRadius={artboard.radius}
          {...fillProps}
        />
      ) : null}
      {cover && processed ? (
        <KImage
          image={processed}
          x={cover.x - artboard.width * (overscan - 1) / 2 + offset.x}
          y={cover.y - artboard.height * (overscan - 1) / 2 + offset.y}
          width={cover.width}
          height={cover.height}
          listening={false}
        />
      ) : null}
      {noiseImage ? (
        <Rect
          name="noise-overlay"
          width={artboard.width}
          height={artboard.height}
          fillPatternImage={noiseImage}
          fillPatternRepeat="repeat"
          fillPatternScaleX={1}
          fillPatternScaleY={1}
          opacity={artboard.noise}
          listening={false}
        />
      ) : null}
      {backdrop && patternImage ? (
        <Rect
          width={artboard.width}
          height={artboard.height}
          fillPatternImage={patternImage as unknown as HTMLImageElement}
          fillPatternRepeat="repeat"
          fillPatternX={offset.x}
          fillPatternY={offset.y}
          fillPatternScaleX={backdrop.patternScale / 32}
          fillPatternScaleY={backdrop.patternScale / 32}
          opacity={backdrop.patternOpacity}
          listening={false}
        />
      ) : null}
      {backdrop && backdrop.overlayOpacity > 0 ? (
        <Rect
          width={artboard.width}
          height={artboard.height}
          fill={backdrop.overlayColor}
          opacity={backdrop.overlayOpacity}
          globalCompositeOperation="multiply"
          listening={false}
        />
      ) : null}
      {backdrop && shadowOverlayImage ? (
        <Rect
          width={artboard.width}
          height={artboard.height}
          fillPatternImage={shadowOverlayImage as unknown as HTMLImageElement}
          fillPatternRepeat="repeat"
          fillPatternX={offset.x * 0.5}
          fillPatternY={offset.y * 0.5}
          fillPatternScaleX={artboard.width / SHADOW_OVERLAY_TILE}
          fillPatternScaleY={artboard.width / SHADOW_OVERLAY_TILE}
          opacity={backdrop.shadowOverlayOpacity}
          globalCompositeOperation="multiply"
          listening={false}
        />
      ) : null}
    </>
  );
}
