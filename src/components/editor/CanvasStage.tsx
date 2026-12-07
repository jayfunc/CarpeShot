"use client";

import Konva from "konva";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Arrow,
  Circle,
  Ellipse,
  Group,
  Layer,
  Line,
  Rect,
  Stage,
  Transformer,
} from "react-konva";
import type { AnimSnapshot, Annotation, Tool } from "@/lib/scene/types";
import { useEditor } from "@/lib/store";
import { annotationBounds, orderedLayers } from "@/lib/scene/ops";
import { canvasToBlob, clamp, uid } from "@/lib/utils";
import { CODE_FONT, codeLayout, resolveTheme } from "@/lib/code";
import { getVideoEl, seekVideo } from "@/lib/video";
import { hasTilt, projectQuad, refreshTiltedVideos } from "@/lib/perspective";
import {
  applySnapshotToScene,
  sampleTimelineSnapshot,
  snapshotScene,
} from "@/lib/timeline";
import { backdropOf } from "@/lib/scene/defaults";
import { backdropParallaxOffset } from "@/lib/backdrop";
import { applyElementTiming, hasElementTiming } from "@/lib/scene/timing";
import { computeSnap } from "@/lib/scene/snap";
import type { SnapGuide } from "@/lib/scene/snap";
import { BackdropTop } from "./BackdropTop";
import { Btn, IconBtn } from "@/components/ui";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n";
import { ArtboardBackground } from "./ArtboardBackground";
import { ShotNode } from "./ShotNode";
import { AnnotationView } from "./AnnotationView";

// Only the left button starts node dragging; middle-drag is reserved for tilt and panning.
Konva.dragButtons = [0];

export interface CanvasHandle {
  fit: () => void;
  exportImage: (opts: { mime: string; longEdge?: number; quality?: number }) => Promise<Blob>;
  exportVideo: (opts: {
    longEdge: number;
    fps: number;
    format: "mp4" | "webm";
    onProgress?: (progress: number) => void;
  }) => Promise<Blob>;
  previewTimeline: (progress: number) => void;
  stopPreview: () => void;
  captureThumbnail: (progress: number, width: number) => Promise<string>;
}

interface ViewState {
  zoom: number;
  x: number;
  y: number;
}

type DraftTool = Extract<Tool, "rect" | "ellipse" | "arrow" | "pen" | "blur" | "pixelate">;

interface DraftShape {
  tool: DraftTool;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  points: number[];
}

const TEXT_FONT = "Inter, 'Segoe UI', system-ui, sans-serif";
const DEFAULT_ANNOTATION_COLOR = "#ffffff";

function normalized(draft: DraftShape) {  const x = Math.min(draft.x0, draft.x1);
  const y = Math.min(draft.y0, draft.y1);
  return { x, y, width: Math.abs(draft.x1 - draft.x0), height: Math.abs(draft.y1 - draft.y0) };
}

function readableTextColor(hex: string): string {
  const value = hex.replace("#", "");
  if (value.length !== 6) return "#111827";
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.62 ? "#111827" : hex;
}

export const CanvasStage = forwardRef<
  CanvasHandle,
  { onFiles: (files: File[]) => void; onImport: () => void }
>(function CanvasStage({ onFiles, onImport }, ref) {
    const { t } = useI18n();
    const scene = useEditor((s) => s.scene);
    const previewSnapshot = useEditor((s) => s.previewSnapshot);
    const previewTime = useEditor((s) => s.previewTime);
    const renderScene = useMemo(() => {
      const next = previewSnapshot ? applySnapshotToScene(scene, previewSnapshot) : scene;
      if (previewSnapshot && previewTime != null) applyElementTiming(next, previewTime);
      return next;
    }, [scene, previewSnapshot, previewTime]);
    const backdropOffset = useMemo(() => backdropParallaxOffset(renderScene), [renderScene]);
    const accent = useEditor((s) => s.accent) || "#3f8477";
    const tool = useEditor((s) => s.tool);
    const selectedId = useEditor((s) => s.selectedId);
    const selectedKind = useEditor((s) => s.selectedKind);
    const editingId = useEditor((s) => s.editingId);
    const update = useEditor((s) => s.update);
    const select = useEditor((s) => s.select);
    const setEditing = useEditor((s) => s.setEditing);
    const beginGesture = useEditor((s) => s.beginGesture);
    const endGesture = useEditor((s) => s.endGesture);

    const wrapRef = useRef<HTMLDivElement>(null);
    const stageRef = useRef<Konva.Stage>(null);
    const layerRef = useRef<Konva.Layer>(null);
    const worldRef = useRef<Konva.Group>(null);
    const artboardRef = useRef<Konva.Group>(null);
    const trRef = useRef<Konva.Transformer>(null);
    const outlineRef = useRef<Konva.Group>(null);
    const tiltOutlineRef = useRef<Konva.Group>(null);
    const zoomOutlineRef = useRef<Konva.Group>(null);
    const previewRef = useRef<{ snapshot: AnimSnapshot | null; time: number | null }>({
      snapshot: null,
      time: null,
    });
    const tiltDragRef = useRef<{
      pointer: { x: number; y: number };
      baseRx: number;
      baseRy: number;
      kind: "shot" | "annotation";
      targetId: string;
    } | null>(null);
    const tiltHandleRef = useRef<
      | {
          mode: "resize";
          baseW: number;
          baseH: number;
          centerX: number;
          centerY: number;
          startDist: number;
        }
      | {
          mode: "rotate";
          baseRotation: number;
          centerX: number;
          centerY: number;
          startAngle: number;
        }
      | null
    >(null);

    const [size, setSize] = useState({ width: 0, height: 0 });
    const [view, setView] = useState<ViewState>({ zoom: 1, x: 0, y: 0 });
    const [draft, setDraft] = useState<DraftShape | null>(null);
    const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
    const panRef = useRef<{
      pointer: { x: number; y: number };
      origin: { x: number; y: number };
    } | null>(null);

    const artboard = scene.artboard;

    const fit = useCallback(() => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const cw = wrap.clientWidth;
      const ch = wrap.clientHeight;
      const a = useEditor.getState().scene.artboard;
      const zoom = clamp(Math.min((cw - 96) / a.width, (ch - 96) / a.height), 0.05, 2);
      setView({
        zoom,
        x: (cw - a.width * zoom) / 2,
        y: (ch - a.height * zoom) / 2,
      });
    }, []);

    useEffect(() => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      let first = true;
      const ro = new ResizeObserver(() => {
        setSize({ width: wrap.clientWidth, height: wrap.clientHeight });
        if (first && wrap.clientWidth > 0) {
          first = false;
          requestAnimationFrame(fit);
        }
      });
      ro.observe(wrap);
      setSize({ width: wrap.clientWidth, height: wrap.clientHeight });
      if (wrap.clientWidth > 0) {
        first = false;
        requestAnimationFrame(fit);
      }
      return () => ro.disconnect();
    }, [fit]);

    const prevDims = useRef({ w: artboard.width, h: artboard.height });
    useEffect(() => {
      if (prevDims.current.w !== artboard.width || prevDims.current.h !== artboard.height) {
        prevDims.current = { w: artboard.width, h: artboard.height };
        requestAnimationFrame(fit);
      }
    }, [artboard.width, artboard.height, fit]);

    useEffect(() => {
      const tr = trRef.current;
      const stage = stageRef.current;
      if (!tr || !stage) return;
      const selectedShot =
        selectedKind === "shot" && selectedId
          ? scene.shots.find((shot) => shot.id === selectedId)
          : undefined;
      const zoomed = Boolean(selectedShot && Math.abs((selectedShot.zoom ?? 1) - 1) > 0.01);
      if (
        selectedKind === "shot" &&
        selectedId &&
        !(selectedShot && (hasTilt(selectedShot) || zoomed))
      ) {
        const node = stage.findOne("#" + selectedId);
        tr.nodes(node ? [node] : []);
        tr.resizeEnabled(true);
        tr.rotateEnabled(true);
        tr.rotationSnaps([0, 90, 180, 270]);
        tr.keepRatio(true);
        tr.enabledAnchors(["top-left", "top-right", "bottom-left", "bottom-right"]);
        tr.borderStroke(accent);
        tr.borderStrokeWidth(2);
        tr.borderDash([8, 5]);
        tr.padding(2);
        tr.anchorStroke(accent);
        tr.anchorStrokeWidth(2);
        tr.anchorFill("#ffffff");
        tr.anchorSize(9);
        tr.anchorCornerRadius(2);
      } else {
        tr.nodes([]);
      }
      layerRef.current?.batchDraw();
    }, [selectedId, selectedKind, scene.shots, accent]);

    const hasVideo = scene.shots.some((shot) => Boolean(shot.video));
    useEffect(() => {
      if (!hasVideo) return;
      let raf = 0;
      const loop = () => {
        layerRef.current?.batchDraw();
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(raf);
    }, [hasVideo]);

    useEffect(() => {
      const stage = stageRef.current;
      if (!stage) return;
      let lastKey = "";
      const onDragMove = (event: Konva.KonvaEventObject<DragEvent>) => {
        const target = event.target;
        const id = target.id();
        if (!id) return;
        const scale = Math.max(0.01, Math.abs(target.getAbsoluteScale().x));
        const result = computeSnap(
          useEditor.getState().scene,
          id,
          target.x(),
          target.y(),
          6 / scale,
        );
        if (result.x !== target.x() || result.y !== target.y()) {
          target.position({ x: result.x, y: result.y });
        }
        const key = result.guides
          .map((guide) => `${guide.axis}:${guide.position}`)
          .join("|");
        if (key !== lastKey) {
          lastKey = key;
          setSnapGuides(result.guides);
        }
      };
      const onDragEnd = () => {
        lastKey = "";
        setSnapGuides([]);
      };
      stage.on("dragmove", onDragMove);
      stage.on("dragend", onDragEnd);
      return () => {
        stage.off("dragmove", onDragMove);
        stage.off("dragend", onDragEnd);
      };
    }, []);

    const pointerInArtboard = useCallback((): { x: number; y: number } | null => {
      const group = artboardRef.current;
      if (!group) return null;
      return group.getRelativePointerPosition();
    }, []);

    const worldPointFromEvent = useCallback((event: PointerEvent): { x: number; y: number } | null => {
      const stage = stageRef.current;
      const world = worldRef.current;
      if (!stage || !world) return null;
      const rect = stage.container().getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      return world.getAbsoluteTransform().copy().invert().point(point);
    }, []);

    const bindTiltHandle = useCallback(() => {
      const onMove = (event: PointerEvent) => {
        const drag = tiltHandleRef.current;
        const pointer = worldPointFromEvent(event);
        if (!drag || !pointer || !selectedId) return;
        if (drag.mode === "resize") {
          const distance = Math.hypot(pointer.x - drag.centerX, pointer.y - drag.centerY);
          const minRatio = Math.max(24 / drag.baseW, 24 / drag.baseH, 0.05);
          const ratio = Math.max(minRatio, distance / drag.startDist);
          update(
            (s) => {
              const target = s.shots.find((item) => item.id === selectedId);
              if (!target) return;
              target.width = Math.round(drag.baseW * ratio);
              target.height = Math.round(drag.baseH * ratio);
              target.x = Math.round(drag.centerX - target.width / 2);
              target.y = Math.round(drag.centerY - target.height / 2);
            },
            { history: false },
          );
        } else {
          const angle = Math.atan2(pointer.y - drag.centerY, pointer.x - drag.centerX);
          let delta = ((angle - drag.startAngle) * 180) / Math.PI;
          while (delta > 180) delta -= 360;
          while (delta < -180) delta += 360;
          update(
            (s) => {
              const target = s.shots.find((item) => item.id === selectedId);
              if (target) target.rotation = Math.round((drag.baseRotation + delta) * 10) / 10;
            },
            { history: false },
          );
        }
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        tiltHandleRef.current = null;
        if (wrapRef.current) {
          wrapRef.current.style.cursor = tool === "select" ? "default" : "crosshair";
        }
        endGesture();
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    }, [endGesture, selectedId, tool, update, worldPointFromEvent]);

    const beginTiltResize = useCallback(
      (corner: { x: number; y: number }, center: { x: number; y: number }, width: number, height: number) => {
        beginGesture();
        tiltHandleRef.current = {
          mode: "resize",
          baseW: width,
          baseH: height,
          centerX: center.x,
          centerY: center.y,
          startDist: Math.max(1, Math.hypot(corner.x - center.x, corner.y - center.y)),
        };
        bindTiltHandle();
      },
      [beginGesture, bindTiltHandle],
    );

    const beginTiltRotate = useCallback(
      (handle: { x: number; y: number }, center: { x: number; y: number }, baseRotation: number) => {
        beginGesture();
        tiltHandleRef.current = {
          mode: "rotate",
          baseRotation,
          centerX: center.x,
          centerY: center.y,
          startAngle: Math.atan2(handle.y - center.y, handle.x - center.x),
        };
        bindTiltHandle();
      },
      [beginGesture, bindTiltHandle],
    );

    const commitDraft = useCallback(
      (current: DraftShape) => {
        const { width: aw, height: ah } = useEditor.getState().scene.artboard;
        const id = uid();
        if (current.tool === "pen") {
          if (current.points.length < 4) return;
          update(
            (s) => {
              s.annotations.push({
                id,
                type: "draw",
                x: 0,
                y: 0,
                points: current.points,
                color: DEFAULT_ANNOTATION_COLOR,
                strokeWidth: 6,
              });
            },
            { history: true },
          );
          select(id, "annotation");
          return;
        }
        const x1 = clamp(current.x1, 0, aw);
        const y1 = clamp(current.y1, 0, ah);
        const x = Math.min(current.x0, x1);
        const y = Math.min(current.y0, y1);
        const width = Math.abs(x1 - current.x0);
        const height = Math.abs(y1 - current.y0);
        if (width < 6 && height < 6) return;
        let node: Annotation | null = null;
        switch (current.tool) {
          case "rect":
            node = {
              id,
              type: "rect",
              x,
              y,
              width,
              height,
              color: DEFAULT_ANNOTATION_COLOR,
              strokeWidth: 4,
              filled: false,
              radius: 6,
            };
            break;
          case "ellipse":
            node = {
              id,
              type: "ellipse",
              x,
              y,
              width,
              height,
              color: DEFAULT_ANNOTATION_COLOR,
              strokeWidth: 4,
              filled: false,
            };
            break;
          case "arrow":
            node = {
              id,
              type: "arrow",
              x: current.x0,
              y: current.y0,
              points: [0, 0, x1 - current.x0, y1 - current.y0],
              color: DEFAULT_ANNOTATION_COLOR,
              strokeWidth: 5,
            };
            break;
          case "blur":
          case "pixelate":
            node = {
              id,
              type: "redaction",
              x,
              y,
              width: Math.max(8, width),
              height: Math.max(8, height),
              mode: current.tool === "blur" ? "blur" : "pixelate",
              strength: current.tool === "blur" ? 14 : 16,
            };
            break;
        }
        if (!node) return;
        const created = node;
        update((s) => s.annotations.push(created), { history: true });
        select(id, "annotation");
      },
      [select, update],
    );

    const beginTiltDrag = useCallback(
      (kind: "shot" | "annotation", id: string, pointer: { x: number; y: number }) => {
        const scene = useEditor.getState().scene;
        let baseRx = 0;
        let baseRy = 0;
        if (kind === "shot") {
          const shot = scene.shots.find((item) => item.id === id);
          if (!shot || shot.device) return false;
          baseRx = shot.tilt?.rx ?? 0;
          baseRy = shot.tilt?.ry ?? 0;
        } else {
          const node = scene.annotations.find((item) => item.id === id);
          if (!node || node.type !== "text") return false;
          baseRx = node.tilt?.rx ?? 0;
          baseRy = node.tilt?.ry ?? 0;
        }
        tiltDragRef.current = { pointer, baseRx, baseRy, kind, targetId: id };
        beginGesture();
        if (wrapRef.current) wrapRef.current.style.cursor = "grabbing";
        return true;
      },
      [beginGesture],
    );

    const handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
      if (e.evt instanceof MouseEvent && e.evt.button === 1) {
        const stage = stageRef.current;
        const pointer = stage?.getPointerPosition();
        if (pointer && tool === "select" && selectedId) {
          if (selectedKind === "shot") {
            let node: Konva.Node | null = e.target;
            while (node && node.name() !== "shot-group") node = node.getParent();
            if (node && node.id() === selectedId && beginTiltDrag("shot", selectedId, pointer)) {
              e.evt.preventDefault();
              return;
            }
          } else if (selectedKind === "annotation") {
            let node: Konva.Node | null = e.target;
            while (node && node.id() !== selectedId) node = node.getParent();
            if (node && beginTiltDrag("annotation", selectedId, pointer)) {
              e.evt.preventDefault();
              return;
            }
          }
        }
        if (pointer) {
          e.evt.preventDefault();
          panRef.current = { pointer, origin: { x: view.x, y: view.y } };
        }
        return;
      }
      if (tool === "select") {
        const target = e.target;
        const isBackground =
          target === target.getStage() ||
          target.name() === "artboard-bg" ||
          target.name() === "artboard-shadow";
        if (isBackground) select(null);
        return;
      }
      const position = pointerInArtboard();
      if (!position) return;
      if (
        position.x < 0 ||
        position.y < 0 ||
        position.x > artboard.width ||
        position.y > artboard.height
      ) {
        return;
      }
      if (tool === "text") {
        // Create on mouseup so the click sequence finishes before the inline
        // editor mounts; otherwise the same click blurs the new textarea.
        return;
      }
      if (tool === "pen") {
        setDraft({
          tool: "pen",
          x0: position.x,
          y0: position.y,
          x1: position.x,
          y1: position.y,
          points: [position.x, position.y],
        });
        return;
      }
      setDraft({
        tool: tool as DraftTool,
        x0: position.x,
        y0: position.y,
        x1: position.x,
        y1: position.y,
        points: [],
      });
    };

    const handleMouseMove = () => {
      if (tiltDragRef.current) {
        const stage = stageRef.current;
        const pointer = stage?.getPointerPosition();
        if (pointer) {
          const drag = tiltDragRef.current;
          const rx = clamp(drag.baseRx + (pointer.y - drag.pointer.y) * 0.35, -45, 45);
          const ry = clamp(drag.baseRy - (pointer.x - drag.pointer.x) * 0.35, -45, 45);
          update(
            (s) => {
              if (drag.kind === "shot") {
                const shot = s.shots.find((item) => item.id === drag.targetId);
                if (!shot) return;
                shot.tilt =
                  Math.abs(rx) < 0.01 && Math.abs(ry) < 0.01 ? undefined : { rx, ry };
              } else {
                const node = s.annotations.find((item) => item.id === drag.targetId);
                if (!node || node.type !== "text") return;
                node.tilt =
                  Math.abs(rx) < 0.01 && Math.abs(ry) < 0.01 ? undefined : { rx, ry };
              }
            },
            { history: false },
          );
        }
        return;
      }
      if (panRef.current) {
        const stage = stageRef.current;
        const pointer = stage?.getPointerPosition();
        if (pointer) {
          const pan = panRef.current;
          setView((v) => ({
            ...v,
            x: pan.origin.x + (pointer.x - pan.pointer.x),
            y: pan.origin.y + (pointer.y - pan.pointer.y),
          }));
        }
        return;
      }
      if (!draft) return;
      const position = pointerInArtboard();
      if (!position) return;
      if (draft.tool === "pen") {
        setDraft((current) =>
          current ? { ...current, points: [...current.points, position.x, position.y] } : current,
        );
      } else {
        setDraft((current) =>
          current ? { ...current, x1: position.x, y1: position.y } : current,
        );
      }
    };

    const handleMouseUp = () => {
      if (tiltDragRef.current) {
        tiltDragRef.current = null;
        endGesture();
        if (wrapRef.current) {
          wrapRef.current.style.cursor = tool === "select" ? "default" : "crosshair";
        }
        return;
      }
      if (panRef.current) {
        panRef.current = null;
        return;
      }
      if (tool === "text" && !draft) {
        const position = pointerInArtboard();
        if (
          position &&
          position.x >= 0 &&
          position.y >= 0 &&
          position.x <= artboard.width &&
          position.y <= artboard.height
        ) {
          const id = uid();
          const node: Annotation = {
            id,
            type: "text",
            x: Math.round(position.x),
            y: Math.round(position.y),
            text: "",
            fontSize: Math.round(Math.max(28, artboard.width * 0.035)),
            fontFamily: TEXT_FONT,
            fontWeight: 600,
            color: DEFAULT_ANNOTATION_COLOR,
            align: "left",
            width: Math.round(Math.min(720, artboard.width * 0.55)),
          };
          update((s) => s.annotations.push(node), { history: true });
          select(id, "annotation");
          setEditing(id);
        }
        return;
      }
      if (!draft) return;
      commitDraft(draft);
      setDraft(null);
    };

    const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
      e.evt.preventDefault();
      const stage = stageRef.current;
      if (!stage) return;
      const pointer = stage.getPointerPosition();
      if (!pointer) return;
      setView((v) => {
        const worldX = (pointer.x - v.x) / v.zoom;
        const worldY = (pointer.y - v.y) / v.zoom;
        const next = clamp(v.zoom * (e.evt.deltaY > 0 ? 0.92 : 1.08), 0.05, 4);
        return {
          zoom: next,
          x: pointer.x - worldX * next,
          y: pointer.y - worldY * next,
        };
      });
    };

    const zoomBy = (factor: number) => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const cx = wrap.clientWidth / 2;
      const cy = wrap.clientHeight / 2;
      setView((v) => {
        const next = clamp(v.zoom * factor, 0.05, 4);
        return {
          zoom: next,
          x: cx - ((cx - v.x) / v.zoom) * next,
          y: cy - ((cy - v.y) / v.zoom) * next,
        };
      });
    };

    useImperativeHandle(
      ref,
      () => {
        const captureStage = async (width: number): Promise<string> => {
          const stage = stageRef.current;
          const world = worldRef.current;
          const wrap = wrapRef.current;
          if (!stage || !world || !wrap) return "";
          const a = useEditor.getState().scene.artboard;
          const scale = width / a.width;
          const saved = {
            w: stage.width(),
            h: stage.height(),
            sx: world.scaleX(),
            sy: world.scaleY(),
            x: world.x(),
            y: world.y(),
            tr: trRef.current?.visible() ?? true,
            outline: outlineRef.current?.visible() ?? true,
            tilt: tiltOutlineRef.current?.visible() ?? true,
            zoom: zoomOutlineRef.current?.visible() ?? true,
            vis: wrap.style.visibility,
          };
          try {
            wrap.style.visibility = "hidden";
            trRef.current?.visible(false);
            outlineRef.current?.visible(false);
            tiltOutlineRef.current?.visible(false);
            zoomOutlineRef.current?.visible(false);
            stage.size({
              width: Math.max(2, Math.round(a.width * scale)),
              height: Math.max(2, Math.round(a.height * scale)),
            });
            world.scale({ x: scale, y: scale });
            world.position({ x: 0, y: 0 });
            refreshTiltedVideos();
            stage.draw();
            return stage.toDataURL({ pixelRatio: 1, mimeType: "image/jpeg", quality: 0.7 });
          } finally {
            stage.size({ width: saved.w, height: saved.h });
            world.scale({ x: saved.sx, y: saved.sy });
            world.position({ x: saved.x, y: saved.y });
            trRef.current?.visible(saved.tr);
            outlineRef.current?.visible(saved.outline);
            tiltOutlineRef.current?.visible(saved.tilt);
            zoomOutlineRef.current?.visible(saved.zoom);
            wrap.style.visibility = saved.vis;
            stage.draw();
          }
        };

        return {
        fit,
        exportImage: async (opts) => {
          const stage = stageRef.current;
          const world = worldRef.current;
          const wrap = wrapRef.current;
          const layer = layerRef.current;
          if (!stage || !world || !wrap || !layer) throw new Error("Canvas is not ready");
          const a = useEditor.getState().scene.artboard;
          const scale = opts.longEdge ? opts.longEdge / Math.max(a.width, a.height) : 1;
          const outW = Math.max(1, Math.round(a.width * scale));
          const outH = Math.max(1, Math.round(a.height * scale));
          if (outW * outH > 64_000_000) throw new Error("Output is too large");
          const saved = {
            width: stage.width(),
            height: stage.height(),
            scaleX: world.scaleX(),
            scaleY: world.scaleY(),
            x: world.x(),
            y: world.y(),
            transformer: trRef.current?.visible() ?? true,
            outline: outlineRef.current?.visible() ?? true,
            tiltOutline: tiltOutlineRef.current?.visible() ?? true,
            zoomOutline: zoomOutlineRef.current?.visible() ?? true,
            visibility: wrap.style.visibility,
          };
          try {
            wrap.style.visibility = "hidden";
            trRef.current?.visible(false);
            outlineRef.current?.visible(false);
            tiltOutlineRef.current?.visible(false);
            zoomOutlineRef.current?.visible(false);
            stage.size({ width: outW, height: outH });
            world.scale({ x: scale, y: scale });
            world.position({ x: 0, y: 0 });
            refreshTiltedVideos();
            stage.draw();
            const source = layer.getCanvas()._canvas as HTMLCanvasElement;
            const output = document.createElement("canvas");
            output.width = outW;
            output.height = outH;
            const context = output.getContext("2d");
            if (!context) throw new Error("Export failed");
            context.drawImage(source, 0, 0, outW, outH);
            return await canvasToBlob(output, opts.mime, opts.quality);
          } finally {
            stage.size({ width: saved.width, height: saved.height });
            world.scale({ x: saved.scaleX, y: saved.scaleY });
            world.position({ x: saved.x, y: saved.y });
            trRef.current?.visible(saved.transformer);
            outlineRef.current?.visible(saved.outline);
            tiltOutlineRef.current?.visible(saved.tiltOutline);
            zoomOutlineRef.current?.visible(saved.zoomOutline);
            stage.draw();
            wrap.style.visibility = saved.visibility;
          }
        },
        exportVideo: async (opts) => {
          const stage = stageRef.current;
          const world = worldRef.current;
          const wrap = wrapRef.current;
          const layer = layerRef.current;
          if (!stage || !world || !wrap || !layer) throw new Error("Canvas is not ready");
          if (typeof window === "undefined" || !("VideoEncoder" in window)) {
            throw new Error("Video export requires a Chromium-based browser (WebCodecs).");
          }
          const a = useEditor.getState().scene.artboard;
          const scale = opts.longEdge / Math.max(a.width, a.height);
          let outW = Math.max(2, Math.round(a.width * scale));
          let outH = Math.max(2, Math.round(a.height * scale));
          outW -= outW % 2;
          outH -= outH % 2;
          const fitScale = Math.min(outW / a.width, outH / a.height);
          const offsetX = (outW - a.width * fitScale) / 2;
          const offsetY = (outH - a.height * fitScale) / 2;

          const videoElements = useEditor
            .getState()
            .scene.shots.filter((shot) => shot.video?.src)
            .map((shot) => getVideoEl(shot.video!.src));
          videoElements.forEach((element) => element.pause());
          const sceneState = useEditor.getState().scene;
          const timeline = sceneState.timeline;
          const duration = timeline?.duration ?? 5;
          const animated =
            Boolean(timeline && timeline.keyframes.length) || hasElementTiming(sceneState);
          const waitPaint = () =>
            new Promise<void>((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
            );

          const saved = {
            width: stage.width(),
            height: stage.height(),
            scaleX: world.scaleX(),
            scaleY: world.scaleY(),
            x: world.x(),
            y: world.y(),
            transformer: trRef.current?.visible() ?? true,
            outline: outlineRef.current?.visible() ?? true,
            tiltOutline: tiltOutlineRef.current?.visible() ?? true,
            zoomOutline: zoomOutlineRef.current?.visible() ?? true,
            visibility: wrap.style.visibility,
          };

          try {
            wrap.style.visibility = "hidden";
            trRef.current?.visible(false);
            outlineRef.current?.visible(false);
            tiltOutlineRef.current?.visible(false);
            zoomOutlineRef.current?.visible(false);
            stage.size({ width: outW, height: outH });
            world.scale({ x: fitScale, y: fitScale });
            world.position({ x: offsetX, y: offsetY });

            const canvas = layer.getCanvas()._canvas as HTMLCanvasElement;
            const mediabunny = await import("mediabunny");
            const webm = opts.format === "webm";
            const output = new mediabunny.Output({
              format: webm
                ? new mediabunny.WebMOutputFormat()
                : new mediabunny.Mp4OutputFormat(),
              target: new mediabunny.BufferTarget(),
            });
            const videoSource = new mediabunny.CanvasSource(canvas, {
              codec: webm ? "vp9" : "avc",
              bitrate: Math.round((8_000_000 * outW * outH) / (1920 * 1080)),
            });
            output.addVideoTrack(videoSource, { frameRate: opts.fps });
            await output.start();

            useEditor.getState().setPreviewSnapshot(null);
            const total = Math.max(1, Math.round(duration * opts.fps));
            for (let index = 0; index < total; index += 1) {
              const t = index / total;
              if (animated) {
                const sampled = sampleTimelineSnapshot(
                  timeline,
                  t,
                  snapshotScene(sceneState),
                );
                useEditor.getState().setPreviewSnapshot(sampled, t * duration);
                await waitPaint();
              }
              for (const element of videoElements) {
                const assetDuration = Number.isFinite(element.duration) ? element.duration : 0;
                if (assetDuration > 0.05) {
                  await seekVideo(element, (t * duration) % assetDuration);
                }
              }
              refreshTiltedVideos();
              stage.draw();
              await videoSource.add(t * duration, 1 / opts.fps);
              opts.onProgress?.((index + 1) / total);
            }
            await output.finalize();
            const target = output.target as unknown as { buffer: ArrayBuffer | null };
            if (!target.buffer) throw new Error("Video encoding failed");
            return new Blob([target.buffer], { type: webm ? "video/webm" : "video/mp4" });
          } finally {
            const latest = previewRef.current;
            useEditor.getState().setPreviewSnapshot(latest.snapshot, latest.time);
            videoElements.forEach((element) => element.play().catch(() => {}));
            stage.size({ width: saved.width, height: saved.height });
            world.scale({ x: saved.scaleX, y: saved.scaleY });
            world.position({ x: saved.x, y: saved.y });
            trRef.current?.visible(saved.transformer);
            outlineRef.current?.visible(saved.outline);
            tiltOutlineRef.current?.visible(saved.tiltOutline);
            zoomOutlineRef.current?.visible(saved.zoomOutline);
            await waitPaint();
            stage.draw();
            wrap.style.visibility = saved.visibility;
          }
        },
        previewTimeline: (progress) => {
          const state = useEditor.getState().scene;
          const duration = state.timeline?.duration ?? 5;
          const sampled = sampleTimelineSnapshot(
            state.timeline,
            progress,
            snapshotScene(state),
          );
          previewRef.current = { snapshot: sampled, time: progress * duration };
          useEditor.getState().setPreviewSnapshot(sampled, progress * duration);
        },
        stopPreview: () => {
          previewRef.current = { snapshot: null, time: null };
          useEditor.getState().setPreviewSnapshot(null);
        },
        captureThumbnail: async (progress, width) => {
          const state = useEditor.getState().scene;
          const duration = state.timeline?.duration ?? 5;
          const sampled = sampleTimelineSnapshot(
            state.timeline,
            progress,
            snapshotScene(state),
          );
          useEditor.getState().setPreviewSnapshot(sampled, progress * duration);
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          );
          try {
            return await captureStage(width);
          } finally {
            // Restore the playhead preview, not the raw scene: thumbnail capture may
            // outlive a scrub, and clearing would flash every element back.
            const latest = previewRef.current;
            useEditor.getState().setPreviewSnapshot(latest.snapshot, latest.time);
          }
        },
        };
      },
      [fit],
    );

    const editingAnnotation =
      editingId != null ? scene.annotations.find((item) => item.id === editingId) : undefined;

    const selectedAnnotation =
      selectedKind === "annotation" && selectedId
        ? renderScene.annotations.find(
            (item) => item.id === selectedId && item.visible !== false,
          )
        : undefined;
    const annotationTiltOutline =
      selectedAnnotation && hasTilt(selectedAnnotation) && selectedAnnotation.tilt
        ? (() => {
            const bounds = annotationBounds(selectedAnnotation);
            const quad = projectQuad(
              bounds.width,
              bounds.height,
              selectedAnnotation.rotation ?? 0,
              selectedAnnotation.tilt.rx,
              selectedAnnotation.tilt.ry,
            );
            return quad.flatMap((point) => [bounds.x + point.x, bounds.y + point.y]);
          })()
        : null;
    const selectedBounds =
      selectedAnnotation && !annotationTiltOutline ? annotationBounds(selectedAnnotation) : null;
    const tiltShot =
      selectedKind === "shot" && selectedId
        ? renderScene.shots.find(
            (shot) => shot.id === selectedId && shot.visible !== false,
          )
        : undefined;
    const tiltOutline =
      tiltShot && tiltShot.tilt && hasTilt(tiltShot)
        ? (() => {
            const quad = projectQuad(
              tiltShot.width,
              tiltShot.height,
              tiltShot.rotation ?? 0,
              tiltShot.tilt.rx,
              tiltShot.tilt.ry,
            );
            const zoom = tiltShot.zoom ?? 1;
            const cx = tiltShot.width / 2;
            const cy = tiltShot.height / 2;
            return quad.flatMap((point) => [
              tiltShot.x + cx + (point.x - cx) * zoom,
              tiltShot.y + cy + (point.y - cy) * zoom,
            ]);
          })()
        : annotationTiltOutline;
    const zoomOutline = (() => {
      const shot = tiltShot;
      if (!shot || hasTilt(shot)) return null;
      const zoom = shot.zoom ?? 1;
      if (Math.abs(zoom - 1) < 0.01) return null;
      const width = shot.width * zoom;
      const height = shot.height * zoom;
      return {
        x: shot.x + shot.width / 2 - width / 2,
        y: shot.y + shot.height / 2 - height / 2,
        width,
        height,
      };
    })();
    const tiltHandles =
      tiltShot && tiltOutline && selectedKind === "shot"
        ? (() => {
            const corners = [
              { x: tiltOutline[0], y: tiltOutline[1] },
              { x: tiltOutline[2], y: tiltOutline[3] },
              { x: tiltOutline[4], y: tiltOutline[5] },
              { x: tiltOutline[6], y: tiltOutline[7] },
            ];
            const center = {
              x: tiltShot.x + tiltShot.width / 2,
              y: tiltShot.y + tiltShot.height / 2,
            };
            const mid = {
              x: (corners[0].x + corners[1].x) / 2,
              y: (corners[0].y + corners[1].y) / 2,
            };
            const edge = { x: corners[1].x - corners[0].x, y: corners[1].y - corners[0].y };
            const length = Math.hypot(edge.x, edge.y) || 1;
            let normal = { x: edge.y / length, y: -edge.x / length };
            if ((mid.x - center.x) * normal.x + (mid.y - center.y) * normal.y < 0) {
              normal = { x: -normal.x, y: -normal.y };
            }
            const reach = 26 / view.zoom;
            return {
              corners,
              center,
              rotation: { x: mid.x + normal.x * reach, y: mid.y + normal.y * reach },
              stem: [mid.x, mid.y, mid.x + normal.x * reach, mid.y + normal.y * reach],
              width: tiltShot.width,
              height: tiltShot.height,
              baseRotation: tiltShot.rotation ?? 0,
            };
          })()
        : null;

    const draftPreview = draft
      ? draft.tool === "pen"
        ? null
        : normalized(draft)
      : null;

    const layers = orderedLayers(renderScene);
    const orderedShots = layers.flatMap((layer) =>
      layer.kind === "shot" ? [layer.shot] : [],
    );

    return (
      <div
        ref={wrapRef}
        className="relative h-full w-full overflow-hidden"
        style={{ cursor: tool === "select" ? "default" : "crosshair" }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const files = Array.from(e.dataTransfer.files).filter(
            (file) => file.type.startsWith("image/") || file.type.startsWith("video/"),
          );
          if (files.length) onFiles(files);
        }}
      >
        <Stage
          ref={stageRef}
          width={size.width}
          height={size.height}
          onMouseDown={handleMouseDown}
          onTouchStart={handleMouseDown}
          onMouseMove={handleMouseMove}
          onTouchMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onTouchEnd={handleMouseUp}
          onWheel={handleWheel}
          onContextMenu={(e) => e.evt.preventDefault()}
        >
          <Layer ref={layerRef}>
            <Group ref={worldRef} name="world" x={view.x} y={view.y} scaleX={view.zoom} scaleY={view.zoom}>
              <Rect
                name="artboard-shadow"
                width={renderScene.artboard.width}
                height={renderScene.artboard.height}
                cornerRadius={renderScene.artboard.radius}
                fill="#ffffff"
                shadowColor="#000000"
                shadowOpacity={0.16}
                shadowBlur={42}
                shadowOffsetY={18}
                listening={false}
                visible={renderScene.artboard.background.type !== "none"}
              />
              <Group
                ref={artboardRef}
                name="artboard"
                clipFunc={(ctx) => {
                  const native = ctx as unknown as CanvasRenderingContext2D;
                  native.beginPath();
                  native.roundRect(
                    0,
                    0,
                    renderScene.artboard.width,
                    renderScene.artboard.height,
                    renderScene.artboard.radius,
                  );
                  native.clip();
                }}
              >
                <Group name="backdrop-group" opacity={backdropOf(renderScene).opacity}>
                  <ArtboardBackground
                    artboard={renderScene.artboard}
                    backdrop={backdropOf(renderScene)}
                    offset={backdropOffset}
                  />
                </Group>
                {layers.map((layer) =>
                  layer.kind === "shot" ? (
                    <Group key={layer.id} name="shot-camera">
                      <ShotNode shot={layer.shot} interactive={tool === "select"} />
                    </Group>
                  ) : (
                    <AnnotationView
                      key={layer.id}
                      node={layer.annotation}
                      shots={orderedShots}
                      interactive={tool === "select"}
                      editing={layer.id === editingId}
                    />
                  ),
                )}
                <BackdropTop
                  artboard={renderScene.artboard}
                  backdrop={backdropOf(renderScene)}
                  offset={backdropOffset}
                />
                {snapGuides.map((guide) =>
                  guide.axis === "x" ? (
                    <Line
                      key={`snap-x-${guide.position}`}
                      points={[guide.position, 0, guide.position, renderScene.artboard.height]}
                      stroke={accent}
                      strokeWidth={1 / view.zoom}
                      listening={false}
                    />
                  ) : (
                    <Line
                      key={`snap-y-${guide.position}`}
                      points={[0, guide.position, renderScene.artboard.width, guide.position]}
                      stroke={accent}
                      strokeWidth={1 / view.zoom}
                      listening={false}
                    />
                  ),
                )}
                {selectedBounds ? (
                  <Group ref={outlineRef} listening={false}>
                    <Rect
                      x={selectedBounds.x - 2.5}
                      y={selectedBounds.y - 2.5}
                      width={selectedBounds.width + 5}
                      height={selectedBounds.height + 5}
                      cornerRadius={3}
                      stroke="rgba(255,255,255,0.9)"
                      strokeWidth={4.5}
                      listening={false}
                    />
                    <Rect
                      x={selectedBounds.x - 2}
                      y={selectedBounds.y - 2}
                      width={selectedBounds.width + 4}
                      height={selectedBounds.height + 4}
                      cornerRadius={3}
                      stroke={accent}
                      strokeWidth={2.2}
                      dash={[9, 5]}
                      listening={false}
                    />
                  </Group>
                ) : null}
                {tiltOutline ? (
                  <Group ref={tiltOutlineRef} listening={false}>
                    <Line
                      points={tiltOutline}
                      closed
                      stroke="rgba(255,255,255,0.9)"
                      strokeWidth={4.5}
                      listening={false}
                    />
                    <Line
                      points={tiltOutline}
                      closed
                      stroke={accent}
                      strokeWidth={2.2}
                      dash={[9, 5]}
                      listening={false}
                    />
                  </Group>
                ) : null}
                {tiltHandles ? (
                  <Group name="tilt-handles">
                    <Line
                      points={tiltHandles.stem}
                      stroke={accent}
                      strokeWidth={2}
                      strokeScaleEnabled={false}
                      listening={false}
                    />
                    <Circle
                      x={tiltHandles.rotation.x}
                      y={tiltHandles.rotation.y}
                      radius={5 / view.zoom}
                      fill="#ffffff"
                      stroke={accent}
                      strokeWidth={2}
                      strokeScaleEnabled={false}
                      hitStrokeWidth={10 / view.zoom}
                      onMouseDown={(event) => {
                        event.cancelBubble = true;
                        beginTiltRotate(
                          tiltHandles.rotation,
                          tiltHandles.center,
                          tiltHandles.baseRotation,
                        );
                      }}
                      onTouchStart={(event) => {
                        event.cancelBubble = true;
                        beginTiltRotate(
                          tiltHandles.rotation,
                          tiltHandles.center,
                          tiltHandles.baseRotation,
                        );
                      }}
                      onMouseEnter={() => {
                        if (wrapRef.current) wrapRef.current.style.cursor = "grab";
                      }}
                      onMouseLeave={() => {
                        if (wrapRef.current) {
                          wrapRef.current.style.cursor = tool === "select" ? "default" : "crosshair";
                        }
                      }}
                    />
                    {tiltHandles.corners.map((corner, index) => (
                      <Rect
                        key={index}
                        x={corner.x - 5 / view.zoom}
                        y={corner.y - 5 / view.zoom}
                        width={10 / view.zoom}
                        height={10 / view.zoom}
                        cornerRadius={1 / view.zoom}
                        fill="#ffffff"
                        stroke={accent}
                        strokeWidth={2}
                        strokeScaleEnabled={false}
                        onMouseDown={(event) => {
                          event.cancelBubble = true;
                          beginTiltResize(
                            corner,
                            tiltHandles.center,
                            tiltHandles.width,
                            tiltHandles.height,
                          );
                        }}
                        onTouchStart={(event) => {
                          event.cancelBubble = true;
                          beginTiltResize(
                            corner,
                            tiltHandles.center,
                            tiltHandles.width,
                            tiltHandles.height,
                          );
                        }}
                        onMouseEnter={() => {
                          if (wrapRef.current) {
                            wrapRef.current.style.cursor =
                              index % 2 === 0 ? "nwse-resize" : "nesw-resize";
                          }
                        }}
                        onMouseLeave={() => {
                          if (wrapRef.current) {
                            wrapRef.current.style.cursor =
                              tool === "select" ? "default" : "crosshair";
                          }
                        }}
                      />
                    ))}
                  </Group>
                ) : null}
                {zoomOutline ? (
                  <Group ref={zoomOutlineRef} listening={false}>
                    <Rect
                      x={zoomOutline.x - 2.5}
                      y={zoomOutline.y - 2.5}
                      width={zoomOutline.width + 5}
                      height={zoomOutline.height + 5}
                      cornerRadius={3}
                      stroke="rgba(255,255,255,0.9)"
                      strokeWidth={4.5}
                      listening={false}
                    />
                    <Rect
                      x={zoomOutline.x - 2}
                      y={zoomOutline.y - 2}
                      width={zoomOutline.width + 4}
                      height={zoomOutline.height + 4}
                      cornerRadius={3}
                      stroke={accent}
                      strokeWidth={2.2}
                      dash={[9, 5]}
                      listening={false}
                    />
                  </Group>
                ) : null}
                {draft && draft.tool === "pen" ? (
                  <Line
                    points={draft.points}
                    stroke={DEFAULT_ANNOTATION_COLOR}
                    strokeWidth={6}
                    lineCap="round"
                    lineJoin="round"
                    tension={0.4}
                    listening={false}
                  />
                ) : null}
                {draftPreview ? (
                  draft?.tool === "rect" ? (
                    <Rect
                      x={draftPreview.x}
                      y={draftPreview.y}
                      width={draftPreview.width}
                      height={draftPreview.height}
                      stroke={DEFAULT_ANNOTATION_COLOR}
                      strokeWidth={3}
                      dash={[8, 6]}
                      listening={false}
                    />
                  ) : draft?.tool === "ellipse" ? (
                    <Ellipse
                      x={draftPreview.x + draftPreview.width / 2}
                      y={draftPreview.y + draftPreview.height / 2}
                      radiusX={draftPreview.width / 2}
                      radiusY={draftPreview.height / 2}
                      stroke={DEFAULT_ANNOTATION_COLOR}
                      strokeWidth={3}
                      dash={[8, 6]}
                      listening={false}
                    />
                  ) : draft?.tool === "arrow" ? (
                    <Arrow
                      points={[
                        draft.x0,
                        draft.y0,
                        draft.x1,
                        draft.y1,
                      ]}
                      stroke={DEFAULT_ANNOTATION_COLOR}
                      fill={DEFAULT_ANNOTATION_COLOR}
                      strokeWidth={5}
                      pointerLength={16}
                      pointerWidth={16}
                      listening={false}
                    />
                  ) : (
                    <Rect
                      x={draftPreview.x}
                      y={draftPreview.y}
                      width={draftPreview.width}
                      height={draftPreview.height}
                      fill="rgba(17,17,27,0.45)"
                      stroke="#ffffff"
                      strokeWidth={2}
                      dash={[8, 6]}
                      listening={false}
                    />
                  )
                ) : null}
              </Group>
              <Transformer ref={trRef} />
            </Group>
          </Layer>
        </Stage>

        {editingAnnotation && (editingAnnotation.type === "text" || editingAnnotation.type === "code") ? (
          <Textarea
            key={editingAnnotation.id}
            autoFocus
            spellCheck={false}
            placeholder={
              editingAnnotation.type === "text" ? t("canvas.typeSomething") : undefined
            }
            className="absolute z-20 min-h-0 resize-none rounded-md border border-primary p-1.5 text-sm shadow-xl outline-none"
            style={
              editingAnnotation.type === "text"
                ? {
                    left: view.x + editingAnnotation.x * view.zoom,
                    top: view.y + editingAnnotation.y * view.zoom,
                    width: editingAnnotation.width * view.zoom,
                    minHeight: editingAnnotation.fontSize * 1.4 * view.zoom,
                    fontFamily: editingAnnotation.fontFamily,
                    fontSize: editingAnnotation.fontSize * view.zoom,
                    fontWeight: editingAnnotation.fontWeight,
                    lineHeight: 1.25,
                    background: "rgba(255,255,255,0.96)",
                    color: readableTextColor(editingAnnotation.color),
                  }
                : (() => {
                    const layout = codeLayout(editingAnnotation);
                    const theme = resolveTheme(editingAnnotation.theme);
                    return {
                      left:
                        view.x +
                        (editingAnnotation.x +
                          layout.padding +
                          layout.gutter +
                          layout.marker) *
                          view.zoom,
                      top: view.y + (editingAnnotation.y + layout.codeTop) * view.zoom,
                      width:
                        (editingAnnotation.width -
                          layout.padding * 2 -
                          layout.gutter -
                          layout.marker) *
                        view.zoom,
                      minHeight: layout.lineHeight * layout.lines.length * view.zoom,
                      fontFamily: editingAnnotation.fontFamily ?? CODE_FONT,
                      fontSize: editingAnnotation.fontSize * view.zoom,
                      lineHeight: 1.6,
                      background: theme.bg,
                      color: theme.text,
                    };
                  })()
            }
            value={editingAnnotation.type === "text" ? editingAnnotation.text : editingAnnotation.code}
            onChange={(e) => {
              const value = e.target.value;
              update(
                (s) => {
                  const node = s.annotations.find((item) => item.id === editingAnnotation.id);
                  if (!node) return;
                  if (node.type === "text") node.text = value;
                  else if (node.type === "code") node.code = value;
                },
                { history: false },
              );
            }}
            onFocus={() => beginGesture()}
            onBlur={() => {
              endGesture();
              const state = useEditor.getState();
              const node = state.scene.annotations.find((item) => item.id === editingAnnotation.id);
              if (node && node.type === "text" && !node.text.trim()) {
                state.update((s) => {
                  s.annotations = s.annotations.filter((item) => item.id !== node.id);
                });
                state.select(null);
              }
              setEditing(null);
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") e.currentTarget.blur();
            }}
          />
        ) : null}

        {scene.shots.length === 0 ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <button
              type="button"
              onClick={onImport}
              className="pointer-events-auto cursor-pointer rounded-xl bg-card/85 px-5 py-3 text-sm text-muted-foreground shadow-sm ring-1 ring-border/70 backdrop-blur transition hover:text-foreground hover:ring-primary/60"
            >
              {t("canvas.dropHint")}
            </button>
          </div>
        ) : null}

        <div className="absolute bottom-3 left-3 flex items-center gap-0.5 rounded-lg bg-card/90 p-1 text-xs text-muted-foreground shadow-sm ring-1 ring-border/70 backdrop-blur">
          <IconBtn label={t("canvas.zoomOut")} className="h-6 w-6" onClick={() => zoomBy(1 / 1.15)}>
            −
          </IconBtn>
          <span className="w-10 text-center tabular-nums">{Math.round(view.zoom * 100)}%</span>
          <IconBtn label={t("canvas.zoomIn")} className="h-6 w-6" onClick={() => zoomBy(1.15)}>
            +
          </IconBtn>
          <Btn variant="ghost" className="ml-1 h-6 px-1.5 text-xs text-muted-foreground" onClick={fit}>
            {t("canvas.fit")}
          </Btn>
        </div>
      </div>
    );
  },
);
