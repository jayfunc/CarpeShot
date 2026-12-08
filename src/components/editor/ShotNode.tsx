"use client";

import Konva from "konva";
import { useEffect, useMemo, useRef } from "react";
import { Circle, Group, Image as KImage, Line, Path, Rect, Text } from "react-konva";
import type { Shot } from "@/lib/scene/types";
import { frameStyleOf } from "@/lib/scene/frames";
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

const FRAME_FONT = "system-ui, sans-serif";

// Fluent System Icons (MIT) — 20px regular variants, drawn as filled paths.
const FLUENT_ICONS = {
  chevronLeft:
    "M12.3534 15.8537C12.1585 16.0493 11.8419 16.0499 11.6463 15.855L6.16178 10.39C5.94607 10.1751 5.94607 9.82574 6.16178 9.6108L11.6463 4.14582C11.8419 3.9509 12.1585 3.95147 12.3534 4.14708C12.5483 4.34269 12.5477 4.65927 12.3521 4.85418L7.18753 10.0004L12.3521 15.1466C12.5477 15.3415 12.5483 15.6581 12.3534 15.8537Z",
  chevronRight:
    "M7.64582 4.14708C7.84073 3.95147 8.15731 3.9509 8.35292 4.14582L13.8374 9.6108C14.0531 9.82574 14.0531 10.1751 13.8374 10.39L8.35292 15.855C8.15731 16.0499 7.84073 16.0493 7.64582 15.8537C7.4509 15.6581 7.45147 15.3415 7.64708 15.1466L12.8117 10.0004L7.64708 4.85418C7.45147 4.65927 7.4509 4.34269 7.64582 4.14708Z",
  reload:
    "M4 10C4 6.68629 6.68629 4 10 4C11.7766 4 13.3732 4.77191 14.4723 6H12.5C12.2239 6 12 6.22386 12 6.5C12 6.77614 12.2239 7 12.5 7H15.5C15.7761 7 16 6.77614 16 6.5V3.5C16 3.22386 15.7761 3 15.5 3C15.2239 3 15 3.22386 15 3.5V5.10109C13.7299 3.80499 11.9591 3 10 3C6.13401 3 3 6.13401 3 10C3 13.866 6.13401 17 10 17C13.866 17 17 13.866 17 10C17 9.8191 16.9931 9.6397 16.9796 9.46207C16.9587 9.18673 16.7185 8.98049 16.4431 9.00144C16.1678 9.02239 15.9615 9.26258 15.9825 9.53793C15.9941 9.69034 16 9.84443 16 10C16 13.3137 13.3137 16 10 16C6.68629 16 4 13.3137 4 10Z",
  home:
    "M8.9975 2.38811C9.56767 1.87584 10.4323 1.87584 11.0025 2.38811L16.5025 7.32965C16.8191 7.61414 17 8.01977 17 8.44544V15.4996C17 16.328 16.3284 16.9996 15.5 16.9996H13C12.1716 16.9996 11.5 16.328 11.5 15.4996V11.9996C11.5 11.7234 11.2761 11.4996 11 11.4996H9C8.72386 11.4996 8.5 11.7234 8.5 11.9996V15.4996C8.5 16.328 7.82843 16.9996 7 16.9996H4.5C3.67157 16.9996 3 16.328 3 15.4996V8.44544C3 8.01977 3.18086 7.61414 3.4975 7.32965L8.9975 2.38811ZM10.3342 3.13197C10.1441 2.96122 9.85589 2.96122 9.66583 3.13197L4.16583 8.07351C4.06029 8.16834 4 8.30355 4 8.44544V15.4996C4 15.7757 4.22386 15.9996 4.5 15.9996H7C7.27614 15.9996 7.5 15.7757 7.5 15.4996V11.9996C7.5 11.1711 8.17157 10.4996 9 10.4996H11C11.8284 10.4996 12.5 11.1711 12.5 11.9996V15.4996C12.5 15.7757 12.7239 15.9996 13 15.9996H15.5C15.7761 15.9996 16 15.7757 16 15.4996V8.44544C16 8.30355 15.9397 8.16834 15.8342 8.07351L10.3342 3.13197Z",
  search:
    "M13.7291 14.4362C12.5924 15.411 11.115 16 9.5 16C5.91015 16 3 13.0899 3 9.5C3 5.91015 5.91015 3 9.5 3C13.0899 3 16 5.91015 16 9.5C16 11.115 15.411 12.5924 14.4361 13.7292L17.8535 17.1465C18.0487 17.3417 18.0487 17.6583 17.8535 17.8536C17.6799 18.0271 17.4105 18.0464 17.2156 17.9114L17.1464 17.8536L13.7291 14.4362ZM13.0196 13.7266C13.276 13.5128 13.5127 13.2761 13.7265 13.0197C14.5216 12.0659 15 10.8388 15 9.5C15 6.46243 12.5376 4 9.5 4C6.46243 4 4 6.46243 4 9.5C4 12.5376 6.46243 15 9.5 15C10.8388 15 12.0658 14.5217 13.0196 13.7266Z",
} as const;

function FluentIcon({
  icon,
  x,
  y,
  size,
  fill,
}: {
  icon: keyof typeof FLUENT_ICONS;
  x: number;
  y: number;
  size: number;
  fill: string;
}) {
  return (
    <Path
      data={FLUENT_ICONS[icon]}
      x={x - size / 2}
      y={y - size / 2}
      scaleX={size / 20}
      scaleY={size / 20}
      fill={fill}
    />
  );
}

function FrameChrome({ shot }: { shot: Shot }) {
  const w = shot.width;
  const bar = clamp(w * 0.04, 22, 46);
  const style = frameStyleOf(shot.frame);
  if (style === "none") return null;

  const dark = shot.frame.endsWith("-dark");
  const barFill = dark ? "#202020" : "#f3f3f3";
  const stripFill = dark ? "#202124" : "#dee1e6";
  const toolbarFill = dark ? "#35363a" : "#f1f3f4";
  const glyphFill = dark ? "#e6e6e6" : "#5b5b60";
  const titleFill = dark ? "#d6d6dc" : "#4c4c52";
  const mutedTextFill = dark ? "#9aa0a6" : "#5f6368";
  const titleSize = clamp(bar * 0.34, 9, 13);
  const chromeTextSize = clamp(bar * 0.3, 8, 11);
  const cy = -bar / 2 + 1;
  const title = shot.frameTitle?.trim() || shot.name;
  const url = shot.frameUrl?.trim() || "carpeshot.app";

  const tabW = Math.min(w * 0.3, 240);
  const stripCenter = -bar * 1.5;
  const tabGap = Math.max(3, bar * 0.12);
  const tabTop = -bar * 2 + tabGap;
  const tabHeight = bar - tabGap;
  const tabCenter = tabTop + tabHeight / 2;
  const tabCorner = Math.min(bar * 0.42, tabHeight * 0.55);
  const tabFlare = clamp(bar * 0.28, 3, 8);
  const tabX0 = 8;
  const tabX1 = 8 + tabW;
  const tabBottom = -bar;
  const tabPath = [
    `M ${tabX0} ${tabBottom - tabFlare}`,
    `A ${tabFlare} ${tabFlare} 0 0 1 ${tabX0 - tabFlare} ${tabBottom}`,
    `L ${tabX1 + tabFlare} ${tabBottom}`,
    `A ${tabFlare} ${tabFlare} 0 0 1 ${tabX1} ${tabBottom - tabFlare}`,
    `L ${tabX1} ${tabTop + tabCorner}`,
    `A ${tabCorner} ${tabCorner} 0 0 0 ${tabX1 - tabCorner} ${tabTop}`,
    `L ${tabX0 + tabCorner} ${tabTop}`,
    `A ${tabCorner} ${tabCorner} 0 0 0 ${tabX0} ${tabTop + tabCorner}`,
    "Z",
  ].join(" ");
  const navGap = clamp(bar * 1.15, 26, 44);
  const iconSize = clamp(bar * 0.58, 12, 20);
  const searchIconSize = clamp(bar * 0.4, 9, 14);
  const navX = (index: number) => 18 + index * navGap;
  const omniX = navX(4);
  const omniW = Math.max(40, w - omniX - 64);

  const cellW = clamp(bar * 1.1, 26, 44);
  const glyph = clamp(bar * 0.3, 6, 10);
  const showControls = w > cellW * 3 + 90;
  const controlsX = w - cellW * 3;

  const windowControls = (centerY: number) =>
    showControls
      ? [
          <Line
            key="min"
            points={[
              controlsX + cellW / 2 - glyph / 2,
              centerY,
              controlsX + cellW / 2 + glyph / 2,
              centerY,
            ]}
            stroke={glyphFill}
            strokeWidth={1}
          />,
          <Rect
            key="max"
            x={controlsX + cellW * 1.5 - glyph / 2}
            y={centerY - glyph / 2}
            width={glyph}
            height={glyph}
            stroke={glyphFill}
            strokeWidth={1}
          />,
          <Line
            key="close-a"
            points={[
              controlsX + cellW * 2.5 - glyph / 2,
              centerY - glyph / 2,
              controlsX + cellW * 2.5 + glyph / 2,
              centerY + glyph / 2,
            ]}
            stroke={glyphFill}
            strokeWidth={1}
          />,
          <Line
            key="close-b"
            points={[
              controlsX + cellW * 2.5 + glyph / 2,
              centerY - glyph / 2,
              controlsX + cellW * 2.5 - glyph / 2,
              centerY + glyph / 2,
            ]}
            stroke={glyphFill}
            strokeWidth={1}
          />,
        ]
      : null;

  return (
    <Group listening={false}>
      {style === "chrome" ? (
        <>
          <Rect
            x={0}
            y={-bar * 2}
            width={w}
            height={bar + 2}
            fill={stripFill}
            cornerRadius={[shot.radius, shot.radius, 0, 0]}
          />
          <Rect x={0} y={-bar} width={w} height={bar + 2} fill={toolbarFill} />
        </>
      ) : (
        <Rect
          x={0}
          y={-bar}
          width={w}
          height={bar + 2}
          fill={barFill}
          cornerRadius={[shot.radius, shot.radius, 0, 0]}
        />
      )}

      {style === "chrome" ? (
        <>
          <Path data={tabPath} fill={toolbarFill} />
          <Circle
            x={8 + 16}
            y={tabCenter}
            radius={clamp(bar * 0.12, 2.5, 5.5)}
            fill="#4c8bf5"
          />
          <Text
            text={title}
            x={8 + 30}
            y={tabTop}
            width={Math.max(10, tabW - 54)}
            height={tabHeight}
            verticalAlign="middle"
            wrap="none"
            ellipsis
            fontSize={chromeTextSize}
            fontFamily={FRAME_FONT}
            fill={titleFill}
          />
          <Line
            points={[8 + tabW - 17, tabCenter - 3, 8 + tabW - 11, tabCenter + 3]}
            stroke={mutedTextFill}
            strokeWidth={1.1}
            lineCap="round"
          />
          <Line
            points={[8 + tabW - 11, tabCenter - 3, 8 + tabW - 17, tabCenter + 3]}
            stroke={mutedTextFill}
            strokeWidth={1.1}
            lineCap="round"
          />
          <Line
            points={[8 + tabW + 14, tabCenter, 8 + tabW + 24, tabCenter]}
            stroke={glyphFill}
            strokeWidth={1.2}
            lineCap="round"
          />
          <Line
            points={[8 + tabW + 19, tabCenter - 5, 8 + tabW + 19, tabCenter + 5]}
            stroke={glyphFill}
            strokeWidth={1.2}
            lineCap="round"
          />
          {windowControls(stripCenter)}

          <FluentIcon icon="chevronLeft" x={navX(0)} y={cy} size={iconSize} fill={glyphFill} />
          <FluentIcon icon="chevronRight" x={navX(1)} y={cy} size={iconSize} fill={glyphFill} />
          <FluentIcon icon="reload" x={navX(2)} y={cy} size={iconSize} fill={glyphFill} />
          <FluentIcon icon="home" x={navX(3)} y={cy} size={iconSize} fill={glyphFill} />

          <Rect
            x={omniX}
            y={cy - bar * 0.36}
            width={omniW}
            height={bar * 0.72}
            cornerRadius={bar * 0.36}
            fill={dark ? "#202124" : "#ffffff"}
            stroke={dark ? "#4a4d52" : "#dadce0"}
            strokeWidth={1}
          />
          <FluentIcon
            icon="search"
            x={omniX + 15}
            y={cy}
            size={searchIconSize}
            fill={mutedTextFill}
          />
          <Text
            text={url}
            x={omniX + 26}
            y={cy - bar * 0.36}
            width={Math.max(10, omniW - 38)}
            height={bar * 0.72}
            verticalAlign="middle"
            wrap="none"
            ellipsis
            fontSize={chromeTextSize}
            fontFamily={FRAME_FONT}
            fill={mutedTextFill}
          />
          {[0, 1, 2].map((index) => (
            <Circle
              key={index}
              x={w - 18}
              y={cy + (index - 1) * Math.max(4, bar * 0.15)}
              radius={1.4}
              fill={glyphFill}
            />
          ))}
        </>
      ) : null}

      {style === "windows" ? (
        <>
          <Text
            text={title}
            x={12}
            y={-bar + 1}
            width={Math.max(10, (showControls ? controlsX : w) - 24)}
            height={bar}
            verticalAlign="middle"
            wrap="none"
            ellipsis
            fontSize={titleSize}
            fontFamily={FRAME_FONT}
            fill={titleFill}
          />
          {windowControls(cy)}
        </>
      ) : null}

      <Rect x={0} y={0} width={w} height={1.5} fill={dark ? "rgba(0,0,0,0.55)" : "rgba(0,0,0,0.08)"} />
    </Group>
  );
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
  // A frame bar covers the card's top edge, so the media must square its top
  // corners; otherwise the rounded image leaves a notch under the bar.
  const framed = !deviceSpec && frameStyleOf(shot.frame) !== "none";
  const cardRadius = framed ? [0, 0, shot.radius, shot.radius] : shot.radius;
  const screenRadii = framed ? [0, 0, screenRadius, screenRadius] : screenRadius;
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
    native.roundRect(0, 0, shot.width, shot.height, screenRadii);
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
            cornerRadius={cardRadius}
            {...(deviceSpec ? {} : shadow)}
          />
        )
      ) : (
        <Rect width={shot.width} height={shot.height} fill="#e4e4e7" cornerRadius={cardRadius} />
      )}
      {deviceSpec ? <DeviceOverlay shot={shot} spec={deviceSpec} /> : null}
        </>
      )}
      </Group>
    </Group>
  );
}
