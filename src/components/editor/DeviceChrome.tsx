"use client";

import { Circle, Ellipse, Group, Rect } from "react-konva";
import type { Shot } from "@/lib/scene/types";
import { shadeColor, type DeviceSpec } from "@/lib/devices";
import { clamp } from "@/lib/utils";

type ShadowProps = {
  shadowColor?: string;
  shadowOpacity?: number;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
};

export function DeviceChrome({
  shot,
  spec,
  shadow,
}: {
  shot: Shot;
  spec: DeviceSpec;
  shadow: ShadowProps;
}) {
  const w = shot.width;
  const h = shot.height;
  const color = shot.device?.color ?? spec.colors[0].value;
  const edge = shadeColor(color, -16);
  const highlight = shadeColor(color, 14);

  switch (spec.category) {
    case "phone": {
      const b = clamp(w * 0.032, 8, 24);
      const radius = Math.max(shot.radius + b * 1.4, Math.min(w, h) * 0.13);
      return (
        <Group listening={false}>
          <Rect
            x={-b}
            y={-b}
            width={w + b * 2}
            height={h + b * 2}
            fill={color}
            cornerRadius={radius}
            stroke={edge}
            strokeWidth={1}
            {...shadow}
          />
          <Rect x={-b - 3} y={h * 0.17} width={3} height={h * 0.07} fill={edge} cornerRadius={1.5} />
          <Rect x={-b - 3} y={h * 0.26} width={3} height={h * 0.09} fill={edge} cornerRadius={1.5} />
          <Rect x={w + b} y={h * 0.2} width={3} height={h * 0.11} fill={edge} cornerRadius={1.5} />
          <Rect
            x={-b + 1}
            y={-b + 1}
            width={w + b * 2 - 2}
            height={h + b * 2 - 2}
            cornerRadius={radius - 1}
            stroke={highlight}
            strokeWidth={1.5}
          />
        </Group>
      );
    }
    case "tablet": {
      const b = clamp(w * 0.02, 6, 18);
      const radius = Math.max(shot.radius + b * 1.2, Math.min(w, h) * 0.05);
      return (
        <Group listening={false}>
          <Rect
            x={-b}
            y={-b}
            width={w + b * 2}
            height={h + b * 2}
            fill={color}
            cornerRadius={radius}
            stroke={edge}
            strokeWidth={1}
            {...shadow}
          />
          <Rect
            x={-b + 1}
            y={-b + 1}
            width={w + b * 2 - 2}
            height={h + b * 2 - 2}
            cornerRadius={radius - 1}
            stroke={highlight}
            strokeWidth={1.5}
          />
        </Group>
      );
    }
    case "laptop": {
      const b = clamp(w * 0.016, 5, 12);
      const baseHeight = clamp(h * 0.028, 8, 20);
      const shellRadius = Math.max(6, Math.min(shot.radius + b, Math.min(w, h) * 0.08));
      return (
        <Group listening={false}>
          <Rect
            x={-w * 0.075}
            y={h + b * 0.4 + baseHeight}
            width={w * 1.15}
            height={Math.max(4, baseHeight * 0.3)}
            fill={shadeColor(color, -22)}
            cornerRadius={4}
          />
          <Rect
            x={-w * 0.075}
            y={h + b * 0.4}
            width={w * 1.15}
            height={baseHeight}
            fill={shadeColor(color, -8)}
            cornerRadius={[3, 3, 9, 9]}
          />
          <Rect
            x={w * 0.5 - w * 0.06}
            y={h + b * 0.4}
            width={w * 0.12}
            height={Math.max(3, baseHeight * 0.22)}
            fill={shadeColor(color, -22)}
            cornerRadius={2}
          />
          <Rect
            x={-b}
            y={-b}
            width={w + b * 2}
            height={h + b * 2}
            fill={color}
            cornerRadius={shellRadius}
            stroke={edge}
            strokeWidth={1}
            {...shadow}
          />
          <Rect
            x={-b + 1}
            y={-b + 1}
            width={w + b * 2 - 2}
            height={h + b * 2 - 2}
            cornerRadius={shellRadius - 1}
            stroke={highlight}
            strokeWidth={1.5}
          />
        </Group>
      );
    }
    case "desktop": {
      const b = clamp(w * 0.014, 5, 14);
      const chin = h * 0.095;
      const neckHeight = h * 0.12;
      const standColor = shadeColor(color, -14);
      const shellRadius = Math.max(8, Math.min(shot.radius + b, Math.min(w, h) * 0.035));
      return (
        <Group listening={false}>
          <Rect
            x={w * 0.5 - w * 0.05}
            y={h + b + chin}
            width={w * 0.1}
            height={neckHeight}
            fill={standColor}
            cornerRadius={3}
          />
          <Ellipse
            x={w * 0.5}
            y={h + b + chin + neckHeight + 2}
            radiusX={w * 0.21}
            radiusY={Math.max(6, h * 0.022)}
            fill={standColor}
          />
          <Rect
            x={-b}
            y={-b}
            width={w + b * 2}
            height={h + b * 2 + chin}
            fill={color}
            cornerRadius={shellRadius}
            stroke={edge}
            strokeWidth={1}
            {...shadow}
          />
          <Rect
            x={-b + 1}
            y={-b + 1}
            width={w + b * 2 - 2}
            height={h + b * 2 + chin - 2}
            cornerRadius={shellRadius - 1}
            stroke={highlight}
            strokeWidth={1.5}
          />
        </Group>
      );
    }
    case "monitor": {
      const b = clamp(w * 0.007, 3, 9);
      const neckHeight = h * 0.16;
      const standColor = shadeColor(color, -10);
      const shellRadius = Math.max(4, Math.min(shot.radius + b, Math.min(w, h) * 0.03));
      return (
        <Group listening={false}>
          <Rect
            x={w * 0.5 - w * 0.035}
            y={h + b}
            width={w * 0.07}
            height={neckHeight}
            fill={standColor}
            cornerRadius={2}
          />
          <Ellipse
            x={w * 0.5}
            y={h + b + neckHeight + 2}
            radiusX={w * 0.16}
            radiusY={Math.max(4, h * 0.014)}
            fill={standColor}
          />
          <Rect
            x={-b}
            y={-b}
            width={w + b * 2}
            height={h + b * 2}
            fill={color}
            cornerRadius={shellRadius}
            stroke={edge}
            strokeWidth={1}
            {...shadow}
          />
        </Group>
      );
    }
    case "watch": {
      const b = clamp(w * 0.09, 10, 24);
      const caseRadius = Math.max(shot.radius + b, Math.min(w, h) * 0.26);
      return (
        <Group listening={false}>
          <Rect
            x={w * 0.24}
            y={-b - h * 0.24}
            width={w * 0.52}
            height={h * 0.24 + b}
            fill={shadeColor(color, -34)}
            cornerRadius={[10, 10, 2, 2]}
          />
          <Rect
            x={w * 0.24}
            y={h}
            width={w * 0.52}
            height={h * 0.24 + b}
            fill={shadeColor(color, -34)}
            cornerRadius={[2, 2, 10, 10]}
          />
          <Rect
            x={-b}
            y={-b}
            width={w + b * 2}
            height={h + b * 2}
            fill={color}
            cornerRadius={caseRadius}
            stroke={edge}
            strokeWidth={1}
            {...shadow}
          />
          <Rect
            x={-b + 2}
            y={-b + 2}
            width={w + b * 2 - 4}
            height={h + b * 2 - 4}
            cornerRadius={caseRadius - 2}
            stroke={highlight}
            strokeWidth={1.5}
          />
        </Group>
      );
    }
    case "tv": {
      const b = clamp(w * 0.006, 2, 7);
      return (
        <Group listening={false}>
          <Rect
            x={w * 0.22}
            y={h + b}
            width={w * 0.03}
            height={h * 0.06}
            fill="#3a3a3d"
            cornerRadius={2}
          />
          <Rect
            x={w * 0.75}
            y={h + b}
            width={w * 0.03}
            height={h * 0.06}
            fill="#3a3a3d"
            cornerRadius={2}
          />
          <Rect
            x={-b}
            y={-b}
            width={w + b * 2}
            height={h + b * 2}
            fill={color}
            cornerRadius={Math.max(3, Math.min(shot.radius * 0.5 + b, Math.min(w, h) * 0.02))}
            stroke="#3a3a3d"
            strokeWidth={1}
            {...shadow}
          />
        </Group>
      );
    }
    default:
      return null;
  }
}

export function DeviceOverlay({ shot, spec }: { shot: Shot; spec: DeviceSpec }) {
  const w = shot.width;
  const h = shot.height;
  const color = shot.device?.color ?? spec.colors[0].value;
  const b =
    spec.category === "phone"
      ? clamp(w * 0.032, 8, 24)
      : spec.category === "tablet"
        ? clamp(w * 0.02, 6, 18)
        : clamp(w * 0.014, 5, 14);

  if (spec.notch === "island") {
    const pillWidth = w * 0.27;
    const pillHeight = clamp(w * 0.03, 6, 16);
    return (
      <Group listening={false}>
        <Rect
          x={w / 2 - pillWidth / 2}
          y={Math.max(4, b * 0.35)}
          width={pillWidth}
          height={pillHeight}
          fill="#08080a"
          cornerRadius={pillHeight / 2}
        />
        <Circle
          x={w / 2 + pillWidth * 0.31}
          y={Math.max(4, b * 0.35) + pillHeight / 2}
          radius={Math.max(1.6, pillHeight * 0.14)}
          fill="#1f2937"
        />
      </Group>
    );
  }
  if (spec.notch === "notch") {
    const notchWidth = w * 0.38;
    const notchHeight = clamp(b * 0.7, 5, 14);
    return (
      <Rect
        x={w / 2 - notchWidth / 2}
        y={0}
        width={notchWidth}
        height={notchHeight}
        fill="#08080a"
        cornerRadius={[0, 0, notchHeight / 2, notchHeight / 2]}
        listening={false}
      />
    );
  }
  if (spec.notch === "hole") {
    return (
      <Circle
        x={w / 2}
        y={Math.max(5, b * 0.55)}
        radius={clamp(w * 0.012, 2.5, 6)}
        fill="#08080a"
        listening={false}
      />
    );
  }
  if (spec.notch === "dot") {
    return (
      <Group listening={false}>
        <Circle
          x={w / 2}
          y={Math.max(3, b * 0.46)}
          radius={clamp(w * 0.006, 1.8, 4)}
          fill="#0a0a0c"
        />
        <Circle
          x={w / 2}
          y={Math.max(3, b * 0.46)}
          radius={clamp(w * 0.0028, 0.8, 1.8)}
          fill="#233047"
        />
      </Group>
    );
  }
  if (spec.category === "watch") {
    return (
      <Circle
        x={w + b * 0.6}
        y={h * 0.28}
        radius={b * 0.42}
        fill={shadeColor(color, -18)}
        listening={false}
      />
    );
  }
  return null;
}
