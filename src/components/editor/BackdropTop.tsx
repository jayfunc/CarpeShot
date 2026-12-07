"use client";

import { useMemo } from "react";
import { Rect } from "react-konva";
import type { Artboard, BackdropSettings } from "@/lib/scene/types";
import { SHADOW_OVERLAY_TILE, shadowOverlayCanvas } from "@/lib/backdrop";

export function BackdropTop({
  artboard,
  backdrop,
  offset = { x: 0, y: 0 },
}: {
  artboard: Artboard;
  backdrop?: BackdropSettings;
  offset?: { x: number; y: number };
}) {
  const overlayId = backdrop?.shadowOverlayId ?? "none";
  const overlayMode = backdrop?.shadowOverlayMode ?? "overlay";
  const overlayImage = useMemo(
    () => overlayMode === "overlay" ? shadowOverlayCanvas(overlayId) : undefined,
    [overlayId, overlayMode],
  );

  if (!backdrop) return null;
  const radius = Math.max(artboard.width, artboard.height) * 0.78;
  const amount = Math.min(0.9, backdrop.vignette);

  return (
    <>
      {overlayImage ? (
        <Rect
          width={artboard.width}
          height={artboard.height}
          fillPatternImage={overlayImage as unknown as HTMLImageElement}
          fillPatternRepeat="repeat"
          fillPatternX={offset.x * 0.25}
          fillPatternY={offset.y * 0.25}
          fillPatternScaleX={artboard.width / SHADOW_OVERLAY_TILE}
          fillPatternScaleY={artboard.width / SHADOW_OVERLAY_TILE}
          opacity={backdrop.shadowOverlayOpacity}
          globalCompositeOperation="multiply"
          listening={false}
        />
      ) : null}
      {amount > 0 ? (
        <Rect
          width={artboard.width}
          height={artboard.height}
          fillRadialGradientStartPoint={{ x: artboard.width / 2, y: artboard.height / 2 }}
          fillRadialGradientEndPoint={{ x: artboard.width / 2, y: artboard.height / 2 }}
          fillRadialGradientStartRadius={0}
          fillRadialGradientEndRadius={radius}
          fillRadialGradientColorStops={[
            0,
            "rgba(0,0,0,0)",
            0.55,
            `rgba(0,0,0,${(amount * 0.15).toFixed(3)})`,
            1,
            `rgba(0,0,0,${amount.toFixed(3)})`,
          ]}
          listening={false}
        />
      ) : null}
    </>
  );
}
