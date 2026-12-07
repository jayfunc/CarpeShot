import type { Background, BackdropSettings, FrameKind, Scene } from "./types";
import { addShot } from "./ops";
import { MESH_PRESETS, meshCss } from "@/lib/mesh";

export const DEFAULT_BACKDROP: BackdropSettings = {
  vignette: 0,
  pattern: "none",
  patternOpacity: 0.12,
  patternScale: 16,
  patternColor: "#ffffff",
  overlayColor: "#000000",
  overlayOpacity: 0,
  blur: 0,
  saturation: 1,
  opacity: 1,
  shadowOverlayId: "none",
  shadowOverlayOpacity: 0.3,
  shadowOverlayMode: "overlay",
  parallax: false,
};

export function backdropOf(scene: Scene): BackdropSettings {
  return { ...DEFAULT_BACKDROP, ...(scene.backdrop ?? {}) };
}

export interface GradientPreset {
  id: string;
  name: string;
  from: string;
  to: string;
  angle: number;
}

export const GRADIENT_PRESETS: GradientPreset[] = [
  { id: "studio", name: "Studio", from: "#161b1a", to: "#33514a", angle: 135 },
  { id: "sunset", name: "Sunset", from: "#ff9a9e", to: "#fac5c0", angle: 120 },
  { id: "ocean", name: "Ocean", from: "#4facfe", to: "#00f2fe", angle: 140 },
  { id: "mint", name: "Mint", from: "#d4fc79", to: "#96e6a1", angle: 130 },
  { id: "midnight", name: "Midnight", from: "#0f2027", to: "#2c5364", angle: 160 },
  { id: "peach", name: "Peach", from: "#f6d365", to: "#fda085", angle: 110 },
  { id: "lavender", name: "Lavender", from: "#a18cd1", to: "#fbc2eb", angle: 150 },
  { id: "graphite", name: "Graphite", from: "#232526", to: "#414345", angle: 125 },
  { id: "blossom", name: "Blossom", from: "#ffdde1", to: "#ee9ca7", angle: 135 },
  { id: "aurora", name: "Aurora", from: "#00c6ff", to: "#0072ff", angle: 200 },
  { id: "ember", name: "Ember", from: "#f83600", to: "#f9d423", angle: 100 },
  { id: "slate", name: "Slate", from: "#e2e8f0", to: "#94a3b8", angle: 135 },
];

export const SOLID_PRESETS: string[] = [
  "#ffffff",
  "#f4f4f5",
  "#f8fafc",
  "#eef2ff",
  "#dcfce7",
  "#fef3c7",
  "#fee2e2",
  "#0f172a",
  "#111113",
  "#18181b",
];

export const ASPECT_PRESETS: Array<{ id: string; label: string; width: number; height: number }> = [
  { id: "wide", label: "16:9", width: 1600, height: 900 },
  { id: "wide10", label: "16:10", width: 1600, height: 1000 },
  { id: "classic", label: "4:3", width: 1440, height: 1080 },
  { id: "square", label: "1:1", width: 1080, height: 1080 },
  { id: "portrait", label: "4:5", width: 1080, height: 1350 },
  { id: "story", label: "9:16", width: 1080, height: 1920 },
];

export const FRAME_OPTIONS: Array<{ id: FrameKind; label: string }> = [
  { id: "none", label: "None" },
  { id: "browser", label: "Browser" },
  { id: "browser-dark", label: "Dark browser" },
  { id: "phone", label: "Phone" },
  { id: "tablet", label: "Tablet" },
  { id: "laptop", label: "Laptop" },
];

export const DEFAULT_CODE = `import { CarpeShot } from "carpeshot";

export default function App() {
  return (
    <CarpeShot
      theme="midnight"
      background="iris"
      glow
    />
  );
}`;

export function backgroundCss(bg: Background): string {
  if (bg.type === "solid") return bg.color;
  if (bg.type === "gradient") return `linear-gradient(${bg.angle}deg, ${bg.from}, ${bg.to})`;
  if (bg.type === "mesh") {
    const preset = MESH_PRESETS.find((item) => item.id === bg.preset) ?? MESH_PRESETS[0];
    return meshCss(preset.id, bg.colors);
  }
  if (bg.type === "none") {
    return "repeating-conic-gradient(#e4e4e7 0% 25%, #ffffff 0% 50%) 50% / 12px 12px";
  }
  return "linear-gradient(135deg, #e5e7eb, #f8fafc)";
}

export function baseScene(): Scene {
  return {
    version: 1,
    artboard: {
      width: 1600,
      height: 1000,
      padding: 10,
      radius: 16,
      background: { type: "gradient", from: "#161b1a", to: "#33514a", angle: 135 },
      noise: 0.04,
    },
    shots: [],
    annotations: [],
  };
}

export function demoScene(): Scene {
  const scene = baseScene();
  const src = createShowcaseImage();
  if (src) {
    const shot = addShot(scene, src, { width: 1280, height: 800 }, "Welcome");
    shot.radius = 14;
  }
  return scene;
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function createShowcaseImage(): string {
  if (typeof document === "undefined") return "";
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 800;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const backdrop = ctx.createLinearGradient(0, 0, 1280, 800);
  backdrop.addColorStop(0, "#0c0e10");
  backdrop.addColorStop(1, "#121518");
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, 1280, 800);

  ctx.save();
  rr(ctx, 40, 40, 1200, 720, 26);
  ctx.fillStyle = "#121417";
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = "#26263a";
  ctx.lineWidth = 2;

  ctx.fillStyle = "#181b1f";
  ctx.fillRect(40, 40, 1200, 56);

  for (const [i, color] of ["#ff5f57", "#febc2e", "#28c840"].entries()) {
    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.arc(78 + i * 26, 68, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  rr(ctx, 340, 54, 660, 28, 14);
  ctx.fillStyle = "#1c1c2c";
  ctx.fill();
  ctx.fillStyle = "#8b8ba3";
  ctx.font = '15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("carpeshot.app", 670, 74);
  ctx.textAlign = "left";

  ctx.fillStyle = "#12121e";
  rr(ctx, 64, 112, 236, 624, 18);
  ctx.fill();

  const logoGrad = ctx.createLinearGradient(70, 124, 120, 178);
  logoGrad.addColorStop(0, "#8fb3a8");
  logoGrad.addColorStop(1, "#d8c3a0");
  ctx.fillStyle = logoGrad;
  rr(ctx, 86, 136, 36, 36, 11);
  ctx.fill();

  for (let i = 0; i < 7; i += 1) {
    rr(ctx, 84, 206 + i * 56, 108 + (i % 3) * 26, 16, 8);
    ctx.fillStyle = i === 0 ? "#3b3b5c" : "#20202f";
    ctx.fill();
  }

  const hero = ctx.createLinearGradient(330, 112, 1212, 424);
  hero.addColorStop(0, "#233f39");
  hero.addColorStop(0.55, "#497e71");
  hero.addColorStop(1, "#bfa982");
  ctx.fillStyle = hero;
  rr(ctx, 330, 112, 882, 312, 22);
  ctx.fill();

  ctx.fillStyle = "rgba(255,255,255,0.16)";
  rr(ctx, 382, 158, 196, 34, 17);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText("CARPESHOT", 406, 180);

  ctx.fillStyle = "rgba(255,255,255,0.96)";
  ctx.font = '700 48px "Segoe UI", system-ui, sans-serif';
  ctx.fillText("Make screenshots", 382, 262);
  ctx.fillText("worth posting.", 382, 320);

  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = '20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText("Free, open source, no watermark.", 382, 368);

  for (let i = 0; i < 3; i += 1) {
    const y = 456 + i * 104;
    ctx.fillStyle = "#15151f";
    rr(ctx, 330, y, 882, 84, 16);
    ctx.fill();
    ctx.strokeStyle = "#25253a";
    ctx.stroke();

    ctx.fillStyle = "#1f1f30";
    ctx.beginPath();
    ctx.arc(368, y + 42, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#2a2a40";
    rr(ctx, 402, y + 24, 220 + i * 40, 12, 6);
    ctx.fill();
    rr(ctx, 402, y + 48, 140, 10, 5);
    ctx.fill();

    ctx.fillStyle = i === 1 ? "#22c55e" : "#8fb3a8";
    rr(ctx, 1130, y + 32, 58, 20, 10);
    ctx.fill();
  }

  ctx.restore();
  return canvas.toDataURL("image/png");
}
