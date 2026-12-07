export interface CustomGradientPreset {
  id: string;
  from: string;
  to: string;
  angle: number;
}

export interface CustomMeshPreset {
  id: string;
  colors: [string, string, string];
}

export interface CustomSolidPreset {
  id: string;
  color: string;
}

const GRADIENT_KEY = "carpeshot:custom-gradients";
const MESH_KEY = "carpeshot:custom-meshes";
const SOLID_KEY = "carpeshot:custom-solids";
export const MAX_CUSTOM_PRESETS = 16;

function isColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

function isGradientPreset(value: unknown): value is CustomGradientPreset {
  if (!value || typeof value !== "object") return false;
  const preset = value as Record<string, unknown>;
  return (
    typeof preset.id === "string" &&
    isColor(preset.from) &&
    isColor(preset.to) &&
    typeof preset.angle === "number" &&
    Number.isFinite(preset.angle)
  );
}

function isMeshPreset(value: unknown): value is CustomMeshPreset {
  if (!value || typeof value !== "object") return false;
  const preset = value as Record<string, unknown>;
  return (
    typeof preset.id === "string" &&
    Array.isArray(preset.colors) &&
    preset.colors.length === 3 &&
    preset.colors.every(isColor)
  );
}

function isSolidPreset(value: unknown): value is CustomSolidPreset {
  if (!value || typeof value !== "object") return false;
  const preset = value as Record<string, unknown>;
  return typeof preset.id === "string" && isColor(preset.color);
}

function readPresets<T>(key: string, guard: (value: unknown) => value is T): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(guard).slice(-MAX_CUSTOM_PRESETS) : [];
  } catch {
    return [];
  }
}

function writePresets(key: string, presets: unknown[]) {
  try {
    localStorage.setItem(key, JSON.stringify(presets.slice(-MAX_CUSTOM_PRESETS)));
  } catch {
    // storage may be unavailable
  }
}

const EMPTY_GRADIENTS: CustomGradientPreset[] = [];
const EMPTY_MESHES: CustomMeshPreset[] = [];
const EMPTY_SOLIDS: CustomSolidPreset[] = [];
let gradientCache: CustomGradientPreset[] | null = null;
let meshCache: CustomMeshPreset[] | null = null;
let solidCache: CustomSolidPreset[] | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeCustomPresets(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCustomGradientsSnapshot(): CustomGradientPreset[] {
  gradientCache ??= readPresets(GRADIENT_KEY, isGradientPreset);
  return gradientCache;
}

export function getCustomGradientsServerSnapshot(): CustomGradientPreset[] {
  return EMPTY_GRADIENTS;
}

export function saveCustomGradients(presets: CustomGradientPreset[]) {
  gradientCache = presets.slice(-MAX_CUSTOM_PRESETS);
  writePresets(GRADIENT_KEY, gradientCache);
  emit();
}

export function getCustomMeshesSnapshot(): CustomMeshPreset[] {
  meshCache ??= readPresets(MESH_KEY, isMeshPreset);
  return meshCache;
}

export function getCustomMeshesServerSnapshot(): CustomMeshPreset[] {
  return EMPTY_MESHES;
}

export function saveCustomMeshes(presets: CustomMeshPreset[]) {
  meshCache = presets.slice(-MAX_CUSTOM_PRESETS);
  writePresets(MESH_KEY, meshCache);
  emit();
}

export function getCustomSolidsSnapshot(): CustomSolidPreset[] {
  solidCache ??= readPresets(SOLID_KEY, isSolidPreset);
  return solidCache;
}

export function getCustomSolidsServerSnapshot(): CustomSolidPreset[] {
  return EMPTY_SOLIDS;
}

export function saveCustomSolids(presets: CustomSolidPreset[]) {
  solidCache = presets.slice(-MAX_CUSTOM_PRESETS);
  writePresets(SOLID_KEY, solidCache);
  emit();
}
