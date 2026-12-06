import type { DeviceCategory, NotchKind, Shot, ShotDevice } from "@/lib/scene/types";

export interface DeviceColor {
  name: string;
  value: string;
}

export interface DeviceSpec {
  id: string;
  name: string;
  category: DeviceCategory;
  /** Portrait screen width / height. */
  aspect: number;
  notch: NotchKind;
  colors: DeviceColor[];
}

const IPHONE_COLORS: DeviceColor[] = [
  { name: "Natural Titanium", value: "#c2bcb2" },
  { name: "Black Titanium", value: "#3a3a3c" },
  { name: "White Titanium", value: "#f2f2f0" },
  { name: "Blue Titanium", value: "#a7c1d9" },
  { name: "Desert Titanium", value: "#c9a77b" },
];

const IPAD_COLORS: DeviceColor[] = [
  { name: "Space Gray", value: "#6e6e73" },
  { name: "Silver", value: "#e3e4e6" },
  { name: "Blue", value: "#a9c3d9" },
  { name: "Purple", value: "#c8c2de" },
  { name: "Yellow", value: "#e8d7a3" },
  { name: "Pink", value: "#ebc6c9" },
];

const MACBOOK_COLORS: DeviceColor[] = [
  { name: "Silver", value: "#e3e4e6" },
  { name: "Space Gray", value: "#6e6e73" },
  { name: "Midnight", value: "#2a2e38" },
  { name: "Starlight", value: "#eae4d6" },
];

const IMAC_COLORS: DeviceColor[] = [
  { name: "Silver", value: "#d9dadf" },
  { name: "Blue", value: "#a7bbd1" },
  { name: "Green", value: "#b3c9ae" },
  { name: "Pink", value: "#e5c3c6" },
  { name: "Orange", value: "#e7b08c" },
  { name: "Purple", value: "#cfc7e0" },
];

const MONITOR_COLORS: DeviceColor[] = [
  { name: "Silver", value: "#d4d5da" },
  { name: "Space Gray", value: "#5c5f66" },
];

const WATCH_COLORS: DeviceColor[] = [
  { name: "Silver", value: "#d4d5d8" },
  { name: "Midnight", value: "#2c2c2e" },
  { name: "Titanium", value: "#b9b4a9" },
  { name: "Black", value: "#1d1d1f" },
];

const PIXEL_COLORS: DeviceColor[] = [
  { name: "Obsidian", value: "#202124" },
  { name: "Snow", value: "#e8eaed" },
  { name: "Hazel", value: "#7b6957" },
];

const GALAXY_COLORS: DeviceColor[] = [
  { name: "Titanium Gray", value: "#8f8f94" },
  { name: "Black", value: "#2b2b2d" },
  { name: "Violet", value: "#c9bce6" },
  { name: "Blue", value: "#7fa8c9" },
];

const NOTHING_COLORS: DeviceColor[] = [
  { name: "White", value: "#f1f1ef" },
  { name: "Black", value: "#1a1a1a" },
];

const DELL_COLORS: DeviceColor[] = [{ name: "Gray", value: "#6b6e73" }];
const TV_COLORS: DeviceColor[] = [{ name: "Black", value: "#1a1a1c" }];

export const DEVICES: DeviceSpec[] = [
  { id: "iphone-18-pro", name: "iPhone 18 Pro", category: "phone", aspect: 0.462, notch: "island", colors: IPHONE_COLORS },
  { id: "iphone-18-pro-max", name: "iPhone 18 Pro Max", category: "phone", aspect: 0.462, notch: "island", colors: IPHONE_COLORS },
  { id: "iphone-duo-closed", name: "iPhone Duo Closed", category: "phone", aspect: 0.45, notch: "notch", colors: IPHONE_COLORS },
  { id: "iphone-duo-open", name: "iPhone Duo Open", category: "phone", aspect: 0.84, notch: "hole", colors: IPHONE_COLORS },
  { id: "iphone-17-pro", name: "iPhone 17 Pro", category: "phone", aspect: 0.462, notch: "island", colors: IPHONE_COLORS },
  { id: "iphone-17-pro-max", name: "iPhone 17 Pro Max", category: "phone", aspect: 0.462, notch: "island", colors: IPHONE_COLORS },
  { id: "iphone-air", name: "iPhone Air", category: "phone", aspect: 0.5, notch: "island", colors: IPHONE_COLORS },
  { id: "iphone-17", name: "iPhone 17", category: "phone", aspect: 0.462, notch: "island", colors: IPHONE_COLORS },
  { id: "iphone-16-pro", name: "iPhone 16 Pro", category: "phone", aspect: 0.462, notch: "island", colors: IPHONE_COLORS },
  { id: "iphone-16-pro-max", name: "iPhone 16 Pro Max", category: "phone", aspect: 0.462, notch: "island", colors: IPHONE_COLORS },
  { id: "iphone-16-plus", name: "iPhone 16 Plus", category: "phone", aspect: 0.462, notch: "island", colors: IPHONE_COLORS },
  { id: "iphone-16", name: "iPhone 16", category: "phone", aspect: 0.462, notch: "island", colors: IPHONE_COLORS },
  { id: "iphone-15-pro", name: "iPhone 15 Pro", category: "phone", aspect: 0.462, notch: "island", colors: IPHONE_COLORS },
  { id: "iphone-15-pro-max", name: "iPhone 15 Pro Max", category: "phone", aspect: 0.462, notch: "island", colors: IPHONE_COLORS },
  { id: "iphone-15", name: "iPhone 15", category: "phone", aspect: 0.462, notch: "island", colors: IPHONE_COLORS },
  { id: "iphone-15-plus", name: "iPhone 15 Plus", category: "phone", aspect: 0.462, notch: "island", colors: IPHONE_COLORS },
  { id: "iphone-13-pro", name: "iPhone 13 Pro", category: "phone", aspect: 0.462, notch: "notch", colors: IPHONE_COLORS },
  { id: "iphone-13", name: "iPhone 13", category: "phone", aspect: 0.462, notch: "notch", colors: IPHONE_COLORS },
  { id: "iphone-13-mini", name: "iPhone 13 Mini", category: "phone", aspect: 0.462, notch: "notch", colors: IPHONE_COLORS },
  { id: "iphone-se", name: "iPhone SE", category: "phone", aspect: 0.562, notch: "none", colors: IPHONE_COLORS },
  { id: "pixel-7", name: "Pixel 7", category: "phone", aspect: 0.45, notch: "hole", colors: PIXEL_COLORS },
  { id: "galaxy-s24-ultra", name: "Galaxy S24 Ultra", category: "phone", aspect: 0.462, notch: "hole", colors: GALAXY_COLORS },
  { id: "nothing-phone", name: "Nothing Phone", category: "phone", aspect: 0.462, notch: "hole", colors: NOTHING_COLORS },
  { id: "ipad-a16", name: "iPad A16", category: "tablet", aspect: 0.75, notch: "dot", colors: IPAD_COLORS },
  { id: "ipad-pro-13-m4", name: "iPad Pro 13 M4", category: "tablet", aspect: 0.75, notch: "dot", colors: IPAD_COLORS },
  { id: "ipad-pro-11-m4", name: "iPad Pro 11 M4", category: "tablet", aspect: 0.75, notch: "dot", colors: IPAD_COLORS },
  { id: "ipad-pro-12-9", name: "iPad Pro 12.9", category: "tablet", aspect: 0.75, notch: "dot", colors: IPAD_COLORS },
  { id: "ipad-9", name: "iPad 9", category: "tablet", aspect: 0.75, notch: "dot", colors: IPAD_COLORS },
  { id: "ipad-air", name: "iPad Air", category: "tablet", aspect: 0.75, notch: "dot", colors: IPAD_COLORS },
  { id: "ipad-mini", name: "iPad Mini", category: "tablet", aspect: 0.75, notch: "dot", colors: IPAD_COLORS },
  { id: "macbook-air-13-m5", name: "MacBook Air 13 M5", category: "laptop", aspect: 0.625, notch: "notch", colors: MACBOOK_COLORS },
  { id: "macbook-air-15-m5", name: "MacBook Air 15 M5", category: "laptop", aspect: 0.625, notch: "notch", colors: MACBOOK_COLORS },
  { id: "macbook-neo", name: "MacBook Neo", category: "laptop", aspect: 0.625, notch: "notch", colors: MACBOOK_COLORS },
  { id: "macbook-air-13-gen-4", name: "MacBook Air 13 Gen 4", category: "laptop", aspect: 0.625, notch: "notch", colors: MACBOOK_COLORS },
  { id: "macbook-pro-16-gen-5", name: "MacBook Pro 16 Gen 5", category: "laptop", aspect: 0.625, notch: "notch", colors: MACBOOK_COLORS },
  { id: "macbook-pro-14-gen-5", name: "MacBook Pro 14 Gen 5", category: "laptop", aspect: 0.625, notch: "notch", colors: MACBOOK_COLORS },
  { id: "dell-latitude", name: "Dell Latitude", category: "laptop", aspect: 0.5625, notch: "none", colors: DELL_COLORS },
  { id: "imac-24", name: "iMac 24", category: "desktop", aspect: 0.5625, notch: "dot", colors: IMAC_COLORS },
  { id: "pro-display-xdr", name: "Pro Display XDR", category: "monitor", aspect: 0.5625, notch: "none", colors: MONITOR_COLORS },
  { id: "studio-display", name: "Studio Display", category: "monitor", aspect: 0.5625, notch: "dot", colors: MONITOR_COLORS },
  { id: "apple-watch-s10", name: "Apple Watch S10", category: "watch", aspect: 0.82, notch: "none", colors: WATCH_COLORS },
  { id: "apple-watch-ultra-2", name: "Apple Watch Ultra 2", category: "watch", aspect: 0.82, notch: "none", colors: WATCH_COLORS },
  { id: "apple-tv-4k", name: "Apple TV 4K", category: "tv", aspect: 0.5625, notch: "none", colors: TV_COLORS },
];

export const DEVICE_CATEGORIES: Array<{ id: DeviceCategory | "all"; label: string }> = [
  { id: "all", label: "All" },
  { id: "phone", label: "Phones" },
  { id: "tablet", label: "Tablets" },
  { id: "laptop", label: "Laptops" },
  { id: "desktop", label: "Desktops" },
  { id: "monitor", label: "Monitors" },
  { id: "watch", label: "Watches" },
  { id: "tv", label: "TV" },
];

export function getDevice(id: string | undefined): DeviceSpec | undefined {
  if (!id) return undefined;
  return DEVICES.find((device) => device.id === id);
}

export function screenAspect(spec: DeviceSpec, orientation: ShotDevice["orientation"]): number {
  return orientation === "portrait" ? spec.aspect : 1 / spec.aspect;
}

export function applyDeviceShape(shot: Shot, spec: DeviceSpec, orientation: ShotDevice["orientation"]): void {
  const aspect = screenAspect(spec, orientation);
  shot.device = {
    id: spec.id,
    color: shot.device?.color ?? spec.colors[0].value,
    orientation,
  };
  shot.frame = "none";
  shot.tilt = undefined;
  shot.height = Math.max(40, Math.round(shot.width / aspect));
  shot.radius = Math.max(6, Math.round(Math.min(shot.width, shot.height) * 0.05));
}

export function shadeColor(hex: string, percent: number): string {
  const value = hex.replace("#", "");
  if (value.length !== 6) return hex;
  const num = parseInt(value, 16);
  const amount = Math.round(2.55 * percent);
  const r = Math.min(255, Math.max(0, (num >> 16) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00ff) + amount));
  const b = Math.min(255, Math.max(0, (num & 0x0000ff) + amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}
