import type { Scene, Shot } from "./types";
import { uid } from "@/lib/utils";
import { fitShots } from "./ops";
import { applyDeviceShape, getDevice } from "@/lib/devices";

let placeholderCache: string | null = null;

export function placeholderShotImage(): string {
  if (placeholderCache) return placeholderCache;
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 600;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 900, 600);
    gradient.addColorStop(0, "#0f0f18");
    gradient.addColorStop(1, "#1d1d33");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 900, 600);
    const accent = ctx.createLinearGradient(240, 220, 660, 380);
    accent.addColorStop(0, "#6366f1");
    accent.addColorStop(1, "#e879f9");
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(240, 220, 420, 160, 18);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.font = '600 26px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("Your screenshot", 450, 312);
    ctx.font = '15px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fillText("Drop or paste an image or video to replace this placeholder", 450, 342);
  }
  placeholderCache = canvas.toDataURL("image/png");
  return placeholderCache;
}

function placeholderShot(): Shot {
  return {
    id: uid(),
    src: placeholderShotImage(),
    name: "Screenshot",
    x: 0,
    y: 0,
    width: 900,
    height: 600,
    radius: 14,
    frame: "none",
    shadow: { enabled: true, blur: 48, opacity: 0.32, offsetY: 20 },
    visible: true,
  };
}

export function ensureShots(scene: Scene, count: number): Shot[] {
  while (scene.shots.length < count) {
    const base = scene.shots[scene.shots.length - 1];
    if (base) {
      const copy = structuredClone(base);
      copy.id = uid();
      const root = base.name.replace(/ \d+$/, "");
      copy.name = `${root} ${scene.shots.length + 1}`;
      scene.shots.push(copy);
    } else {
      scene.shots.push(placeholderShot());
    }
  }
  return scene.shots;
}

export type LayoutId = "two-phones" | "three-phones" | "responsive";

export function applyLayout(scene: Scene, layout: LayoutId): void {
  const a = scene.artboard;
  if (layout === "two-phones") {
    const [first, second] = ensureShots(scene, 2);
    const spec = getDevice("iphone-17-pro");
    if (spec) {
      for (const shot of [first, second]) {
        shot.width = Math.round(a.width * 0.26);
        applyDeviceShape(shot, spec, "portrait");
      }
    }
    first.x = Math.round(a.width * 0.09);
    first.y = Math.round(a.height * 0.16);
    first.rotation = -5;
    second.x = Math.round(a.width * 0.6);
    second.y = Math.round(a.height * 0.1);
    second.rotation = 4;
  } else if (layout === "three-phones") {
    const shots = ensureShots(scene, 3);
    const spec = getDevice("iphone-17-pro");
    shots.forEach((shot, index) => {
      if (spec) {
        shot.width = Math.round(a.width * 0.2);
        applyDeviceShape(shot, spec, "portrait");
      }
      const centers = [0.18, 0.5, 0.82];
      shot.x = Math.round(a.width * centers[index] - shot.width / 2);
      shot.y = Math.round(a.height * (index === 1 ? 0.1 : 0.2));
      shot.rotation = index === 0 ? -6 : index === 2 ? 6 : 0;
    });
  } else if (layout === "responsive") {
    const [laptop, phone] = ensureShots(scene, 2);
    const laptopSpec = getDevice("macbook-pro-14-gen-5");
    if (laptopSpec) {
      laptop.width = Math.round(a.width * 0.6);
      applyDeviceShape(laptop, laptopSpec, "landscape");
    }
    laptop.x = Math.round(a.width * 0.07);
    laptop.y = Math.round(a.height * 0.28);
    laptop.rotation = 0;
    const phoneSpec = getDevice("iphone-17-pro");
    if (phoneSpec) {
      phone.width = Math.round(a.width * 0.18);
      applyDeviceShape(phone, phoneSpec, "portrait");
    }
    phone.x = Math.round(a.width * 0.72);
    phone.y = Math.round(a.height * 0.16);
    phone.rotation = 3;
  }
  fitShots(scene);
}
