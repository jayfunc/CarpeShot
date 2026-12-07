"use client";

import Konva from "konva";
import { useEffect, useMemo, useRef } from "react";
import { Circle, Group, Image as KImage, Line, Rect } from "react-konva";
import type { Shot } from "@/lib/scene/types";
import { useImage } from "@/lib/useImage";
import { useEditor } from "@/lib/store";
import { clamp } from "@/lib/utils";
import { getDevice } from "@/lib/devices";
import { getVideoEl } from "@/lib/video";
import {
  createTiltedCardRenderer,
  hasTilt,
  projectQuad,
  registerTiltedVideoRefresher,
} from "@/lib/perspective";
import { DeviceChrome, DeviceOverlay } from "./DeviceChrome";

function FrameChrome({ shot }: { shot: Shot }) {
  const w = shot.width;
  const h = shot.height;
  switch (shot.frame) {
    case "browser":
    case "browser-dark": {
      const dark = shot.frame === "browser-dark";
      const bar = clamp(w * 0.04, 22, 46);
      return (
        <Group listening={false}>
          <Rect
            x={0}
            y={-bar}
            width={w}
            height={bar + 2}
            fill={dark ? "#1e1e26" : "#ececf1"}
            cornerRadius={[shot.radius, shot.radius, 0, 0]}
          />
          {["#ff5f57", "#febc2e", "#28c840"].map((color, index) => (
            <Circle
              key={color}
              x={16 + index * Math.max(14, bar * 0.5)}
              y={-bar / 2 + 1}
              radius={Math.max(3.2, bar * 0.085)}
              fill={color}
            />
          ))}
          <Rect x={0} y={0} width={w} height={1.5} fill={dark ? "#0c0c11" : "#d9d9e0"} />
        </Group>
      );
    }
    case "phone": {
      const b = clamp(w * 0.032, 8, 18);
      return (
        <Group listening={false}>
          <Rect
            x={-b}
            y={-b}
            width={w + b * 2}
            height={h + b * 2}
            fill="#0a0a0d"
            cornerRadius={shot.radius + b * 1.5}
            stroke="#2a2a33"
            strokeWidth={1}
          />
          <Rect
            x={w / 2 - w * 0.13}
            y={-b * 0.72}
            width={w * 0.26}
            height={b * 0.66}
            fill="#000000"
            cornerRadius={b * 0.32}
          />
        </Group>
      );
    }
    case "tablet": {
      const b = clamp(w * 0.018, 6, 14);
      return (
        <Rect
          x={-b}
          y={-b}
          width={w + b * 2}
          height={h + b * 2}
          fill="#101014"
          cornerRadius={shot.radius + b * 1.3}
          stroke="#2a2a33"
          strokeWidth={1}
          listening={false}
        />
      );
    }
    case "laptop": {
      const b = clamp(w * 0.02, 6, 14);
      return (
        <Group listening={false}>
          <Rect
            x={w * 0.5 - w * 0.075}
            y={h + b * 0.3}
            width={w * 0.15}
            height={4}
            fill="#9aa3af"
            cornerRadius={2}
          />
          <Rect
            x={-w * 0.09}
            y={h + b * 0.3 + 3}
            width={w * 1.18}
            height={clamp(h * 0.03, 8, 18)}
            fill="#c7cdd6"
            cornerRadius={[3, 3, 9, 9]}
          />
          <Rect
            x={-b}
            y={-b}
            width={w + b * 2}
            height={h + b * 2}
            fill="#141419"
            cornerRadius={shot.radius + b}
            stroke="#2a2a33"
            strokeWidth={1}
          />
        </Group>
      );
    }
    default:
      return null;
  }
}

function TiltedCard({
  shot,
  image,
  video,
}: {
  shot: Shot;
  image: HTMLImageElement | null;
  video: HTMLVideoElement | null;
}) {
  const tilt = shot.tilt!;
  const {
    enabled: shadowEnabled,
    blur: shadowBlur,
    opacity: shadowOpacity,
    offsetY: shadowOffsetY,
    offsetX: shadowOffsetX = 0,
  } = shot.shadow;
  const renderer = useMemo(
    () =>
      createTiltedCardRenderer({
        width: shot.width,
        height: shot.height,
        rotation: shot.rotation ?? 0,
        tiltX: tilt.rx,
        tiltY: tilt.ry,
        radius: shot.radius,
        shadow: {
          enabled: shadowEnabled,
          blur: shadowBlur,
          opacity: shadowOpacity,
          offsetY: shadowOffsetY,
          offsetX: shadowOffsetX,
        },
      }),
    [
      shot.width,
      shot.height,
      shot.rotation,
      tilt.rx,
      tilt.ry,
      shot.radius,
      shadowEnabled,
      shadowBlur,
      shadowOpacity,
      shadowOffsetY,
      shadowOffsetX,
    ],
  );
  const source = video ?? image;
  const rendered = useMemo(
    () => (source ? renderer.render(source) : null),
    [renderer, source],
  );

  // Video keeps animating inside the warped texture; re-warp it in place while
  // frames advance (the stage's own video loop redraws the layer each tick).
  useEffect(() => {
    if (!video) return;
    let raf = 0;
    let last = 0;
    let lastTime = -1;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / 30) return;
      if (video.readyState < 2 || video.currentTime === lastTime) return;
      last = now;
      lastTime = video.currentTime;
      renderer.render(video);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [video, renderer]);

  // Export pauses and seeks the video outside the rAF loop, so expose a
  // synchronous re-warp for the export pipeline.
  useEffect(() => {
    if (!video) return;
    return registerTiltedVideoRefresher(shot.id, () => renderer.render(video));
  }, [shot.id, video, renderer]);

  const quad = projectQuad(
    shot.width,
    shot.height,
    shot.rotation ?? 0,
    tilt.rx,
    tilt.ry,
  );
  const hitPoints = quad.flatMap((point) => [point.x, point.y]);
  if (!rendered) return null;
  return (
    <Group>
      <KImage
        image={rendered.canvas}
        x={rendered.x}
        y={rendered.y}
        width={rendered.width}
        height={rendered.height}
        listening={false}
      />
      <Line
        points={hitPoints}
        closed
        fill="rgba(0,0,0,0.001)"
        listening
      />
    </Group>
  );
}

export function ShotNode({ shot, interactive }: { shot: Shot; interactive: boolean }) {
  const image = useImage(shot.src);
  const groupRef = useRef<Konva.Group>(null);
  const update = useEditor((s) => s.update);
  const beginGesture = useEditor((s) => s.beginGesture);
  const endGesture = useEditor((s) => s.endGesture);
  const select = useEditor((s) => s.select);

  const shadow = shot.shadow.enabled
    ? {
        shadowColor: "#000000",
        shadowOpacity: shot.shadow.opacity,
        shadowBlur: shot.shadow.blur,
        shadowOffsetX: shot.shadow.offsetX ?? 0,
        shadowOffsetY: shot.shadow.offsetY,
      }
    : {};

  const deviceSpec = getDevice(shot.device?.id);
  const tiltActive = hasTilt(shot);
  // Konva applies skewX as a raw shear coefficient, so convert degrees to tan().
  const skew = tiltActive ? 0 : Math.tan(((shot.skewX ?? 0) * Math.PI) / 180);
  const contain = image
    ? (() => {
        const scale = Math.min(shot.width / image.width, shot.height / image.height);
        const width = image.width * scale;
        const height = image.height * scale;
        return { x: (shot.width - width) / 2, y: (shot.height - height) / 2, width, height };
      })()
    : null;
  const screenRadius = deviceSpec
    ? Math.max(4, Math.round(Math.min(shot.width, shot.height) * 0.075))
    : shot.radius;
  const videoEl = shot.video ? getVideoEl(shot.video.src) : null;
  const videoContain = shot.video
    ? (() => {
        const aspect =
          shot.video.aspect ??
          (videoEl && videoEl.videoWidth > 0 ? videoEl.videoWidth / videoEl.videoHeight : 16 / 9);
        let width = shot.width;
        let height = width / aspect;
        if (height > shot.height) {
          height = shot.height;
          width = height * aspect;
        }
        return { x: (shot.width - width) / 2, y: (shot.height - height) / 2, width, height };
      })()
    : null;
  const screenClip = (ctx: Konva.Context) => {
    const native = ctx as unknown as CanvasRenderingContext2D;
    native.beginPath();
    native.roundRect(0, 0, shot.width, shot.height, screenRadius);
    native.clip();
  };

  return (
    <Group
      ref={groupRef}
      id={shot.id}
      name="shot-group"
      x={shot.x}
      y={shot.y}
      rotation={tiltActive ? 0 : shot.rotation ?? 0}
      skewX={skew}
      draggable={interactive}
      visible={shot.visible}
      opacity={shot.opacity ?? 1}
      onMouseDown={(e) => {
        if (!interactive) return;
        if (e.evt instanceof MouseEvent && e.evt.button !== 0) return;
        e.cancelBubble = true;
        select(shot.id, "shot");
      }}
      onTouchStart={(e) => {
        if (!interactive) return;
        e.cancelBubble = true;
        select(shot.id, "shot");
      }}
      onDragStart={() => beginGesture()}
      onDragEnd={() => {
        const node = groupRef.current;
        if (!node) return;
        const x = Math.round(node.x());
        const y = Math.round(node.y());
        update(
          (s) => {
            const target = s.shots.find((item) => item.id === shot.id);
            if (target) {
              target.x = x;
              target.y = y;
            }
          },
          { history: false },
        );
        endGesture();
      }}
      onTransformStart={() => beginGesture()}
      onTransformEnd={() => {
        const node = groupRef.current;
        if (!node) return;
        const scale = node.scaleX();
        node.scale({ x: 1, y: 1 });
        const rotation = Math.round(node.rotation());
        // The node scales around its origin while zoom scales around the card
        // centre; shift the origin so the committed card stays where it was.
        const rad = (rotation * Math.PI) / 180;
        const dx = ((scale - 1) * shot.width) / 2;
        const dy = ((scale - 1) * shot.height) / 2;
        const x = Math.round(node.x() + Math.cos(rad) * dx - Math.sin(rad) * dy);
        const y = Math.round(node.y() + Math.sin(rad) * dx + Math.cos(rad) * dy);
        update(
          (s) => {
            const target = s.shots.find((item) => item.id === shot.id);
            if (target) {
              target.x = x;
              target.y = y;
              target.rotation = rotation;
              target.zoom = clamp((target.zoom ?? 1) * scale, 0.4, 2);
            }
          },
          { history: false },
        );
        endGesture();
      }}
    >
      <Group
        x={shot.width / 2}
        y={shot.height / 2}
        offsetX={shot.width / 2}
        offsetY={shot.height / 2}
        scaleX={shot.zoom ?? 1}
        scaleY={shot.zoom ?? 1}
      >
      {tiltActive && (videoEl || image) ? (
        <TiltedCard shot={shot} image={image} video={videoEl} />
      ) : (
        <>
      {deviceSpec ? (
        <DeviceChrome shot={shot} spec={deviceSpec} shadow={shadow} />
      ) : (
        <FrameChrome shot={shot} />
      )}
      {shot.video && videoEl && videoContain ? (
        <Group clipFunc={screenClip}>
          <Rect width={shot.width} height={shot.height} fill="#0b0b12" listening={false} />
          <KImage
            image={videoEl}
            x={videoContain.x}
            y={videoContain.y}
            width={videoContain.width}
            height={videoContain.height}
          />
        </Group>
      ) : image ? (
        deviceSpec && contain ? (
          <Group clipFunc={screenClip}>
            <Rect width={shot.width} height={shot.height} fill="#0b0b12" listening={false} />
            <KImage
              image={image}
              x={contain.x}
              y={contain.y}
              width={contain.width}
              height={contain.height}
            />
          </Group>
        ) : (
          <KImage
            image={image}
            width={shot.width}
            height={shot.height}
            cornerRadius={shot.radius}
            {...(deviceSpec ? {} : shadow)}
          />
        )
      ) : (
        <Rect width={shot.width} height={shot.height} fill="#e4e4e7" cornerRadius={shot.radius} />
      )}
      {deviceSpec ? <DeviceOverlay shot={shot} spec={deviceSpec} /> : null}
        </>
      )}
      </Group>
    </Group>
  );
}
