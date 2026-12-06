import type { Annotation, Background, FrameKind, Scene } from "./types";
import { fitShots, resizeArtboard } from "./ops";
import { applyLayout, type LayoutId } from "./layouts";
import { DEFAULT_CODE } from "./defaults";
import { uid } from "@/lib/utils";

export interface Template {
  id: string;
  name: string;
  category: "Screenshot" | "Social" | "Code" | "Device";
  background: Background;
  artboard: { width: number; height: number; padding: number; radius: number; noise: number };
  frame?: FrameKind;
  addCode?: { theme: "dark" | "light"; language: string };
  layout?: LayoutId;
  shotStyle?: {
    rotation?: number;
    skewX?: number;
    tilt?: { rx: number; ry: number };
  };
}

export const TEMPLATES: Template[] = [
  {
    id: "soft-iris",
    name: "Studio sage",
    category: "Screenshot",
    background: { type: "gradient", from: "#22312e", to: "#547f73", angle: 135 },
    artboard: { width: 1600, height: 1000, padding: 10, radius: 16, noise: 0.04 },
  },
  {
    id: "ocean-glass",
    name: "Ocean glass",
    category: "Screenshot",
    background: { type: "gradient", from: "#1e3a42", to: "#5b8790", angle: 140 },
    artboard: { width: 1600, height: 1000, padding: 12, radius: 22, noise: 0.03 },
    frame: "browser",
  },
  {
    id: "midnight",
    name: "Midnight",
    category: "Screenshot",
    background: { type: "gradient", from: "#0f2027", to: "#2c5364", angle: 160 },
    artboard: { width: 1600, height: 1000, padding: 12, radius: 18, noise: 0.08 },
    frame: "browser-dark",
  },
  {
    id: "paper",
    name: "Paper",
    category: "Screenshot",
    background: { type: "solid", color: "#ece7de" },
    artboard: { width: 1600, height: 1000, padding: 11, radius: 20, noise: 0.02 },
  },
  {
    id: "x-post",
    name: "X post 16:9",
    category: "Social",
    background: { type: "gradient", from: "#151f1d", to: "#3b5a52", angle: 200 },
    artboard: { width: 1600, height: 900, padding: 9, radius: 18, noise: 0.05 },
  },
  {
    id: "bluesky-post",
    name: "Bluesky 16:9",
    category: "Social",
    background: { type: "gradient", from: "#2b3a46", to: "#5d7d8c", angle: 150 },
    artboard: { width: 1200, height: 675, padding: 9, radius: 16, noise: 0.03 },
  },
  {
    id: "story",
    name: "Story 9:16",
    category: "Social",
    background: { type: "gradient", from: "#3a2f2a", to: "#8a6f5c", angle: 180 },
    artboard: { width: 1080, height: 1920, padding: 12, radius: 18, noise: 0.05 },
  },
  {
    id: "square",
    name: "Square post",
    category: "Social",
    background: { type: "gradient", from: "#2a2420", to: "#7b6a55", angle: 120 },
    artboard: { width: 1080, height: 1080, padding: 10, radius: 18, noise: 0.04 },
  },
  {
    id: "code-dark",
    name: "Code · dark",
    category: "Code",
    background: { type: "gradient", from: "#0f2027", to: "#2c5364", angle: 160 },
    artboard: { width: 1600, height: 1000, padding: 12, radius: 18, noise: 0.06 },
    addCode: { theme: "dark", language: "tsx" },
  },
  {
    id: "code-light",
    name: "Code · light",
    category: "Code",
    background: { type: "solid", color: "#eef2ff" },
    artboard: { width: 1600, height: 1000, padding: 12, radius: 18, noise: 0.02 },
    addCode: { theme: "light", language: "tsx" },
  },
  {
    id: "phone-showcase",
    name: "Phone showcase",
    category: "Device",
    background: { type: "gradient", from: "#232526", to: "#414345", angle: 135 },
    artboard: { width: 1080, height: 1350, padding: 14, radius: 16, noise: 0.05 },
    frame: "phone",
  },
  {
    id: "laptop-showcase",
    name: "Laptop showcase",
    category: "Device",
    background: { type: "gradient", from: "#e2e8f0", to: "#94a3b8", angle: 135 },
    artboard: { width: 1600, height: 1000, padding: 12, radius: 16, noise: 0.02 },
    frame: "laptop",
  },
  {
    id: "two-phones",
    name: "Two phones",
    category: "Device",
    background: { type: "mesh", preset: "dusk" },
    artboard: { width: 1600, height: 1000, padding: 10, radius: 18, noise: 0.05 },
    layout: "two-phones",
  },
  {
    id: "three-phones",
    name: "Three phones",
    category: "Device",
    background: { type: "mesh", preset: "aurora" },
    artboard: { width: 1600, height: 1000, padding: 10, radius: 18, noise: 0.05 },
    layout: "three-phones",
  },
  {
    id: "responsive",
    name: "Responsive",
    category: "Device",
    background: { type: "mesh", preset: "glacier" },
    artboard: { width: 1600, height: 1000, padding: 10, radius: 18, noise: 0.03 },
    layout: "responsive",
  },
  {
    id: "tilt",
    name: "3D tilt",
    category: "Screenshot",
    background: { type: "gradient", from: "#1e1b4b", to: "#0f172a", angle: 150 },
    artboard: { width: 1600, height: 900, padding: 12, radius: 16, noise: 0.06 },
    shotStyle: { rotation: -6, tilt: { rx: 14, ry: -20 } },
  },
  {
    id: "cinematic",
    name: "Cinematic",
    category: "Screenshot",
    background: { type: "solid", color: "#0b0b0f" },
    artboard: { width: 1600, height: 800, padding: 13, radius: 14, noise: 0.1 },
    shotStyle: { rotation: 0, skewX: 0 },
  },
  {
    id: "transparent",
    name: "Transparent",
    category: "Screenshot",
    background: { type: "none" },
    artboard: { width: 1600, height: 1000, padding: 8, radius: 12, noise: 0 },
  },
];

function makeCodeNode(scene: Scene, opts: { theme: "dark" | "light"; language: string }): Annotation {
  const width = Math.round(scene.artboard.width * 0.66);
  return {
    id: uid(),
    type: "code",
    x: Math.round((scene.artboard.width - width) / 2),
    y: Math.round(scene.artboard.height * 0.16),
    width,
    code: DEFAULT_CODE,
    language: opts.language,
    fontSize: Math.round(Math.max(14, Math.min(20, width / 46))),
    theme: opts.theme === "dark" ? "midnight" : "paper",
    showLineNumbers: true,
    diff: false,
  };
}

export function applyTemplate(scene: Scene, template: Template): void {
  resizeArtboard(scene, template.artboard.width, template.artboard.height);
  scene.artboard.padding = template.artboard.padding;
  scene.artboard.radius = template.artboard.radius;
  scene.artboard.noise = template.artboard.noise;
  scene.artboard.background = structuredClone(template.background);
  if (template.frame) {
    for (const shot of scene.shots) shot.frame = template.frame;
  }
  if (template.addCode) {
    for (const shot of scene.shots) shot.visible = false;
    scene.annotations = [makeCodeNode(scene, template.addCode)];
  }
  if (template.shotStyle) {
    for (const shot of scene.shots) {
      if (template.shotStyle.rotation !== undefined) shot.rotation = template.shotStyle.rotation;
      if (template.shotStyle.skewX !== undefined) shot.skewX = template.shotStyle.skewX;
      shot.tilt = template.shotStyle.tilt;
    }
  } else {
    for (const shot of scene.shots) shot.tilt = undefined;
  }
  if (template.layout) {
    applyLayout(scene, template.layout);
  }
  fitShots(scene);
}
