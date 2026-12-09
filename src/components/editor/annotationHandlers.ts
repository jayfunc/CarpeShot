"use client";

import Konva from "konva";
import { useEditor } from "@/lib/store";
import { clamp } from "@/lib/utils";

export function useAnnotationHandlers(id: string, interactive: boolean, editable: boolean) {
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
    onTransformStart: () => {
      if (!interactive) return;
      beginGesture();
    },
    onTransformEnd: (e: Konva.KonvaEventObject<Event>) => {
      if (!interactive) return;
      const target = e.target;
      const sx = Math.abs(target.scaleX());
      const sy = Math.abs(target.scaleY());
      target.scale({ x: 1, y: 1 });
      const x = Math.round(target.x());
      const y = Math.round(target.y());
      const rotation = Math.round(target.rotation() * 10) / 10;
      update(
        (s) => {
          const node = s.annotations.find((item) => item.id === id);
          if (!node) return;
          node.x = x;
          node.y = y;
          node.rotation = Math.abs(rotation) < 0.05 ? undefined : rotation;
          switch (node.type) {
            case "text":
              node.width = Math.max(24, Math.round(node.width * sx));
              node.fontSize = clamp(Math.round(node.fontSize * sy), 8, 400);
              break;
            case "code":
              node.width = Math.max(140, Math.round(node.width * sx));
              node.fontSize = clamp(Math.round(node.fontSize * sy), 8, 120);
              break;
            case "social":
              node.width = Math.max(220, Math.round(node.width * sx));
              break;
            case "rect":
            case "ellipse":
              node.width = Math.max(4, Math.round(node.width * sx));
              node.height = Math.max(4, Math.round(node.height * sy));
              break;
            case "redaction":
              node.width = Math.max(8, Math.round(node.width * sx));
              node.height = Math.max(8, Math.round(node.height * sy));
              break;
            case "arrow":
            case "draw": {
              const strokeScale = (sx + sy) / 2;
              node.points = node.points.map((value, index) =>
                Math.round(value * (index % 2 === 0 ? sx : sy)),
              );
              node.strokeWidth = Math.max(1, Math.round(node.strokeWidth * strokeScale));
              break;
            }
          }
        },
        { history: false },
      );
      endGesture();
    },
  };
}
