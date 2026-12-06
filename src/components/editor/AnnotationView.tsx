"use client";

import Konva from "konva";
import { useEffect, useMemo, useRef } from "react";
import { Arrow, Ellipse, Group, Image as KImage, Line, Rect, Shape, Text } from "react-konva";
import type {
  Annotation,
  ArrowNode,
  DrawNode,
  EllipseNode,
  RectNode,
  RedactionNode,
  Shot,
  TextNode,
} from "@/lib/scene/types";
import { useEditor } from "@/lib/store";
import { useImage } from "@/lib/useImage";
import { projectQuad, renderTiltedCard } from "@/lib/perspective";
import { CodeBlock } from "./CodeBlock";
import { SocialCard } from "./SocialCard";

function useAnnotationHandlers(id: string, interactive: boolean, editable: boolean) {
  const select = useEditor((s) => s.select);
  const setEditing = useEditor((s) => s.setEditing);
  const update = useEditor((s) => s.update);
  const beginGesture = useEditor((s) => s.beginGesture);
  const endGesture = useEditor((s) => s.endGesture);

  return {
    draggable: interactive,
    onMouseDown: (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (!interactive) return;
      if (e.evt instanceof MouseEvent && e.evt.button !== 0) return;
      e.cancelBubble = true;
      select(id, "annotation");
    },
    onDblClick: (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (!interactive || !editable) return;
      e.cancelBubble = true;
      select(id, "annotation");
      setEditing(id);
    },
    onDragStart: () => {
      if (!interactive) return;
      beginGesture();
    },
    onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => {
      if (!interactive) return;
      const x = Math.round(e.target.x());
      const y = Math.round(e.target.y());
      update(
        (s) => {
          const node = s.annotations.find((item) => item.id === id);
          if (node) {
            node.x = x;
            node.y = y;
          }
        },
        { history: false },
      );
      endGesture();
    },
  };
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    if (!paragraph) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const token of paragraph.split(/([ ]+)/).filter(Boolean)) {
      if (ctx.measureText(line + token).width <= maxWidth || !line) {
        if (!line && ctx.measureText(token).width > maxWidth) {
          let rest = Array.from(token);
          while (rest.length) {
            let take = rest.length;
            while (take > 1 && ctx.measureText(rest.slice(0, take).join("")).width > maxWidth) {
              take -= 1;
            }
            lines.push(rest.slice(0, take).join(""));
            rest = rest.slice(take);
          }
        } else {
          line += token;
        }
      } else {
        lines.push(line.trimEnd());
        line = ctx.measureText(token).width > maxWidth ? "" : token.trimStart();
        if (!line && ctx.measureText(token).width > maxWidth) {
          let rest = Array.from(token);
          while (rest.length) {
            let take = rest.length;
            while (take > 1 && ctx.measureText(rest.slice(0, take).join("")).width > maxWidth) {
              take -= 1;
            }
            lines.push(rest.slice(0, take).join(""));
            rest = rest.slice(take);
          }
        }
      }
    }
    if (line) lines.push(line.trimEnd());
  }
  return lines.length ? lines : [""];
}

function renderTextTexture(node: TextNode): { canvas: HTMLCanvasElement; height: number } {
  const width = Math.max(1, node.width);
  const lineHeight = node.fontSize * 1.25;
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) return { canvas: document.createElement("canvas"), height: lineHeight };
  measure.font = `${node.fontWeight} ${node.fontSize}px ${node.fontFamily}`;
  const lines = wrapText(measure, node.text, width);
  const height = Math.max(1, lineHeight * lines.length);
  const ratio = 2;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * ratio);
  canvas.height = Math.ceil(height * ratio);
  const ctx = canvas.getContext("2d");
  if (!ctx) return { canvas, height };
  ctx.scale(ratio, ratio);
  ctx.font = measure.font;
  ctx.fillStyle = node.color;
  ctx.textBaseline = "top";
  ctx.textAlign = node.align;
  const x = node.align === "center" ? width / 2 : node.align === "right" ? width : 0;
  lines.forEach((line, index) => ctx.fillText(line, x, index * lineHeight));
  return { canvas, height };
}

function TiltedTextView({
  node,
  interactive,
  editing,
}: {
  node: TextNode;
  interactive: boolean;
  editing: boolean;
}) {
  const handlers = useAnnotationHandlers(node.id, interactive, true);
  const rx = node.tilt?.rx ?? 0;
  const ry = node.tilt?.ry ?? 0;
  const layout = useMemo(() => renderTextTexture(node), [node]);
  const rendered = useMemo(
    () =>
      renderTiltedCard({
        image: layout.canvas,
        width: node.width,
        height: layout.height,
        rotation: node.rotation ?? 0,
        tiltX: rx,
        tiltY: ry,
        radius: 0,
        shadow: { enabled: false, blur: 0, opacity: 0, offsetY: 0, offsetX: 0 },
      }),
    [layout, node.width, node.rotation, rx, ry],
  );
  const quad = projectQuad(node.width, layout.height, node.rotation ?? 0, rx, ry);
  const hitPoints = quad.flatMap((point) => [point.x, point.y]);
  return (
    <Group
      id={node.id}
      x={node.x}
      y={node.y}
      opacity={editing ? 0 : 1}
      {...handlers}
    >
      <KImage
        image={rendered.canvas}
        x={rendered.x}
        y={rendered.y}
        width={rendered.width}
        height={rendered.height}
        listening={false}
      />
      <Line points={hitPoints} closed fill="rgba(0,0,0,0.001)" listening />
    </Group>
  );
}

function TextView({ node, interactive, editing }: { node: TextNode; interactive: boolean; editing: boolean }) {
  const tilted = Boolean(
    node.tilt && (Math.abs(node.tilt.rx) > 0.01 || Math.abs(node.tilt.ry) > 0.01),
  );
  return tilted ? (
    <TiltedTextView node={node} interactive={interactive} editing={editing} />
  ) : (
    <PlainTextView node={node} interactive={interactive} editing={editing} />
  );
}

function PlainTextView({ node, interactive, editing }: { node: TextNode; interactive: boolean; editing: boolean }) {
  const handlers = useAnnotationHandlers(node.id, interactive, true);
  return (
    <Text
      id={node.id}
      x={node.x}
      y={node.y}
      text={node.text}
      width={node.width}
      fontFamily={node.fontFamily}
      fontSize={node.fontSize}
      fontStyle={node.fontWeight >= 600 ? "bold" : "normal"}
      fill={node.color}
      align={node.align}
      lineHeight={1.25}
      wrap="word"
      rotation={node.rotation ?? 0}
      opacity={editing ? 0 : 1}
      {...handlers}
    />
  );
}

function RectView({ node, interactive }: { node: RectNode; interactive: boolean }) {
  const handlers = useAnnotationHandlers(node.id, interactive, false);
  return (
    <Rect
      id={node.id}
      x={node.x}
      y={node.y}
      width={node.width}
      height={node.height}
      cornerRadius={node.radius}
      fill={node.filled ? node.color : undefined}
      stroke={node.filled ? undefined : node.color}
      strokeWidth={node.strokeWidth}
      rotation={node.rotation ?? 0}
      {...handlers}
    />
  );
}

function EllipseView({ node, interactive }: { node: EllipseNode; interactive: boolean }) {
  const handlers = useAnnotationHandlers(node.id, interactive, false);
  return (
    <Group id={node.id} x={node.x} y={node.y} rotation={node.rotation ?? 0} {...handlers}>
      <Ellipse
        x={node.width / 2}
        y={node.height / 2}
        radiusX={node.width / 2}
        radiusY={node.height / 2}
        fill={node.filled ? node.color : undefined}
        stroke={node.filled ? undefined : node.color}
        strokeWidth={node.strokeWidth}
      />
    </Group>
  );
}

function ArrowView({ node, interactive }: { node: ArrowNode; interactive: boolean }) {
  const handlers = useAnnotationHandlers(node.id, interactive, false);
  return (
    <Group id={node.id} x={node.x} y={node.y} rotation={node.rotation ?? 0} {...handlers}>
      <Arrow
        points={node.points}
        stroke={node.color}
        fill={node.color}
        strokeWidth={node.strokeWidth}
        pointerLength={Math.max(10, node.strokeWidth * 3.4)}
        pointerWidth={Math.max(10, node.strokeWidth * 3)}
        lineCap="round"
        hitStrokeWidth={16}
      />
    </Group>
  );
}

function DrawView({ node, interactive }: { node: DrawNode; interactive: boolean }) {
  const handlers = useAnnotationHandlers(node.id, interactive, false);
  return (
    <Group id={node.id} x={node.x} y={node.y} rotation={node.rotation ?? 0} {...handlers}>
      <Line
        points={node.points}
        stroke={node.color}
        strokeWidth={node.strokeWidth}
        lineCap="round"
        lineJoin="round"
        tension={0.4}
        hitStrokeWidth={Math.max(16, node.strokeWidth + 10)}
      />
    </Group>
  );
}

function RedactionView({
  node,
  shots,
  interactive,
}: {
  node: RedactionNode;
  shots: Shot[];
  interactive: boolean;
}) {
  const shapeRef = useRef<Konva.Shape>(null);
  const handlers = useAnnotationHandlers(node.id, interactive, false);

  const source = useMemo(() => {
    const candidates = shots.filter((shot) => shot.visible);
    for (let i = candidates.length - 1; i >= 0; i -= 1) {
      const shot = candidates[i];
      const overlaps =
        node.x < shot.x + shot.width &&
        node.x + node.width > shot.x &&
        node.y < shot.y + shot.height &&
        node.y + node.height > shot.y;
      if (overlaps) return shot;
    }
    return candidates[candidates.length - 1] ?? null;
  }, [shots, node.x, node.y, node.width, node.height]);

  const image = useImage(source?.src);

  useEffect(() => {
    const shape = shapeRef.current;
    if (!shape || !image || !source) return;
    shape.clearCache();
    shape.cache({ pixelRatio: 1 });
    if (node.mode === "pixelate") {
      shape.filters([Konva.Filters.Pixelate]);
      shape.pixelSize(Math.max(3, Math.round(node.strength)));
    } else {
      shape.filters([Konva.Filters.Blur]);
      shape.blurRadius(Math.max(1, node.strength));
    }
    shape.getLayer()?.batchDraw();
  }, [image, source, node.mode, node.strength, node.width, node.height]);

  const scaleX = image && source ? image.width / source.width : 1;
  const scaleY = image && source ? image.height / source.height : 1;

  return (
    <Group id={node.id} x={node.x} y={node.y} rotation={node.rotation ?? 0} {...handlers}>
      {image && source ? null : (
        <Rect width={node.width} height={node.height} fill="rgba(9,9,11,0.5)" cornerRadius={3} />
      )}
      <Shape
        ref={shapeRef}
        width={node.width}
        height={node.height}
        listening={false}
        sceneFunc={(context) => {
          if (!image || !source) return;
          const sx = (node.x - source.x) * scaleX;
          const sy = (node.y - source.y) * scaleY;
          const sw = node.width * scaleX;
          const sh = node.height * scaleY;
          context.drawImage(image, sx, sy, sw, sh, 0, 0, node.width, node.height);
        }}
      />
      <Rect width={node.width} height={node.height} fill="rgba(0,0,0,0.001)" />
    </Group>
  );
}

export function AnnotationView({
  node,
  shots,
  interactive,
  editing,
}: {
  node: Annotation;
  shots: Shot[];
  interactive: boolean;
  editing: boolean;
}) {
  let view = null;
  switch (node.type) {
    case "text":
      view = <TextView node={node} interactive={interactive} editing={editing} />;
      break;
    case "code":
      view = <CodeGroup node={node} interactive={interactive} editing={editing} />;
      break;
    case "social":
      view = <SocialCard node={node} interactive={interactive} />;
      break;
    case "rect":
      view = <RectView node={node} interactive={interactive} />;
      break;
    case "ellipse":
      view = <EllipseView node={node} interactive={interactive} />;
      break;
    case "arrow":
      view = <ArrowView node={node} interactive={interactive} />;
      break;
    case "draw":
      view = <DrawView node={node} interactive={interactive} />;
      break;
    case "redaction":
      view = <RedactionView node={node} shots={shots} interactive={interactive} />;
      break;
    default:
      return null;
  }
  return (
    <Group visible={node.visible !== false} opacity={node.opacity ?? 1}>
      {view}
    </Group>
  );
}

function CodeGroup({
  node,
  interactive,
  editing,
}: {
  node: Extract<Annotation, { type: "code" }>;
  interactive: boolean;
  editing: boolean;
}) {
  const handlers = useAnnotationHandlers(node.id, interactive, true);
  return (
    <Group id={node.id} x={node.x} y={node.y} rotation={node.rotation ?? 0} visible={!editing} {...handlers}>
      <CodeBlock node={node} />
    </Group>
  );
}
