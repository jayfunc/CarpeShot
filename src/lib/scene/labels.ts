import type { MessageKey } from "@/lib/i18n";
import type { Annotation } from "./types";
import type { SceneLayer } from "./ops";

type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

export function annotationContentLabel(node: Annotation, t: Translate): string {
  switch (node.type) {
    case "text":
      return node.text.trim().slice(0, 32) || t("layers.renameText");
    case "code":
      return t("layers.codeLabel", { language: node.language });
    case "social":
      return t(node.platform === "x" ? "layers.postX" : "layers.postBluesky");
    case "redaction":
      return t(node.mode === "blur" ? "layers.blurRegion" : "layers.pixelateRegion");
    case "rect":
      return t("layers.rect");
    case "ellipse":
      return t("layers.ellipse");
    case "arrow":
      return t("layers.arrow");
    case "draw":
      return t("layers.draw");
  }
}

export function annotationLabel(node: Annotation, t: Translate): string {
  return node.name?.trim() || annotationContentLabel(node, t);
}

export function layerLabel(layer: SceneLayer, t: Translate): string {
  return layer.kind === "shot" ? layer.shot.name : annotationLabel(layer.annotation, t);
}
