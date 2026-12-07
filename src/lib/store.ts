"use client";

import { create } from "zustand";
import type { AnimSnapshot, BackdropSettings, Scene, SelectionKind, Tool } from "@/lib/scene/types";
import type { Language } from "@/lib/i18n";
import { backdropOf, baseScene } from "@/lib/scene/defaults";
import { applySnapshotToScene, captureBackdropValues, diffSnapshot, normalizeTimeline, upsertTimelineKeyframe } from "@/lib/timeline";
import { uid } from "@/lib/utils";

const MAX_HISTORY = 60;

const initialLanguage: Language = (() => {
  if (typeof window === "undefined") return "en";
  try {
    return localStorage.getItem("carpeshot:lang") === "zh" ? "zh" : "en";
  } catch {
    return "en";
  }
})();

let gestureSnapshot: Scene | null = null;
let lastHistoryJumpAt = 0;

export function getLastHistoryJumpAt(): number {
  return lastHistoryJumpAt;
}

interface EditorState {
  scene: Scene;
  sceneEpoch: number;
  previewSnapshot: AnimSnapshot | null;
  previewTime: number | null;
  autoKey: boolean;
  palette: string[];
  accent: string;
  language: Language;
  name: string;
  projectId: string;
  past: Scene[];
  future: Scene[];
  selectedId: string | null;
  selectedKind: SelectionKind;
  tool: Tool;
  editingId: string | null;

  update: (mutator: (scene: Scene) => void, opts?: { history?: boolean }) => void;
  updateBackdrop: (patch: Partial<BackdropSettings>, opts?: { history?: boolean }) => void;
  setAutoKey: (enabled: boolean) => void;
  setPreviewSnapshot: (snapshot: AnimSnapshot | null, time?: number | null) => void;
  setPalette: (palette: string[]) => void;
  setAccent: (accent: string) => void;
  setLanguage: (language: Language) => void;
  beginGesture: () => void;
  endGesture: () => void;
  undo: () => void;
  redo: () => void;
  loadScene: (scene: Scene, name: string, projectId?: string) => void;
  newProject: () => void;
  select: (id: string | null, kind?: SelectionKind) => void;
  setTool: (tool: Tool) => void;
  setEditing: (id: string | null) => void;
  setName: (name: string) => void;
}

export const useEditor = create<EditorState>()((set, get) => ({
  scene: baseScene(),
  sceneEpoch: 0,
  previewSnapshot: null,
  previewTime: null,
  autoKey: true,
  palette: [],
  accent: "",
  language: initialLanguage,
  name: "Untitled",
  projectId: uid(),
  past: [],
  future: [],
  selectedId: null,
  selectedKind: null,
  tool: "select",
  editingId: null,

  update(mutator, opts) {
    const history = opts?.history !== false;
    const state = get();
    const next = structuredClone(state.scene);
    mutator(next);
    set({
      scene: next,
      past: history ? [...state.past.slice(-(MAX_HISTORY - 1)), state.scene] : state.past,
      future: history ? [] : state.future,
    });
  },

  updateBackdrop(patch, opts) {
    const state = get();
    const displayed = state.previewSnapshot
      ? applySnapshotToScene(state.scene, state.previewSnapshot)
      : state.scene;
    const edited = { ...displayed, backdrop: { ...backdropOf(displayed), ...patch } };
    const keyed = diffSnapshot(
      { shots: {}, backdrop: captureBackdropValues(displayed) },
      { shots: {}, backdrop: captureBackdropValues(edited) },
    );
    state.update((scene) => {
      scene.backdrop = { ...backdropOf(scene), ...patch };
      // An edit may equal the live value yet differ from the value at the playhead.
      if (state.autoKey && scene.timeline && state.previewTime !== null && keyed) {
        scene.timeline.keyframes = upsertTimelineKeyframe(scene.timeline.keyframes, state.previewTime, keyed);
      }
    }, opts);
  },

  setAutoKey(autoKey) {
    set({ autoKey });
  },

  beginGesture() {
    gestureSnapshot = get().scene;
  },

  setPreviewSnapshot(snapshot, time = null) {
    set({ previewSnapshot: snapshot, previewTime: snapshot ? (time ?? null) : null });
  },

  setPalette(palette) {
    set({ palette });
  },

  setAccent(accent) {
    set({ accent });
  },

  setLanguage(language) {
    try {
      localStorage.setItem("carpeshot:lang", language);
    } catch {
      // storage may be unavailable
    }
    if (typeof document !== "undefined") document.documentElement.lang = language;
    set({ language });
  },

  endGesture() {
    const state = get();
    if (gestureSnapshot && gestureSnapshot !== state.scene) {
      set({
        past: [...state.past.slice(-(MAX_HISTORY - 1)), gestureSnapshot],
        future: [],
      });
    }
    gestureSnapshot = null;
  },

  undo() {
    const state = get();
    if (!state.past.length) return;
    lastHistoryJumpAt = Date.now();
    const previous = state.past[state.past.length - 1];
    set({
      scene: previous,
      past: state.past.slice(0, -1),
      future: [...state.future, state.scene],
      selectedId: null,
      selectedKind: null,
      editingId: null,
    });
  },

  redo() {
    const state = get();
    if (!state.future.length) return;
    lastHistoryJumpAt = Date.now();
    const next = state.future[state.future.length - 1];
    set({
      scene: next,
      future: state.future.slice(0, -1),
      past: [...state.past, state.scene],
      selectedId: null,
      selectedKind: null,
      editingId: null,
    });
  },

  loadScene(scene, name, projectId) {
    gestureSnapshot = null;
    lastHistoryJumpAt = Date.now();
    const next = structuredClone(scene);
    normalizeTimeline(next);
    // Scenes saved before the padding field was removed still carry the old
    // 16px default radius; start them square like new canvases.
    const legacyArtboard = next.artboard as typeof next.artboard & { padding?: number };
    if (legacyArtboard.padding !== undefined) {
      if (legacyArtboard.radius === 16) legacyArtboard.radius = 0;
      delete legacyArtboard.padding;
    }
    set({
      scene: next,
      sceneEpoch: get().sceneEpoch + 1,
      previewSnapshot: null,
      previewTime: null,
      palette: [],
      accent: "",
      name,
      projectId: projectId ?? uid(),
      past: [],
      future: [],
      selectedId: null,
      selectedKind: null,
      editingId: null,
      tool: "select",
    });
  },

  newProject() {
    gestureSnapshot = null;
    lastHistoryJumpAt = Date.now();
    set({
      scene: baseScene(),
      sceneEpoch: get().sceneEpoch + 1,
      previewSnapshot: null,
      previewTime: null,
      palette: [],
      accent: "",
      name: "Untitled",
      projectId: uid(),
      past: [],
      future: [],
      selectedId: null,
      selectedKind: null,
      editingId: null,
      tool: "select",
    });
  },

  select(id, kind = null) {
    if (id === null) {
      set({ selectedId: null, selectedKind: null, editingId: null });
      return;
    }
    set({ selectedId: id, selectedKind: kind, tool: "select" });
  },

  setTool(tool) {
    set({ tool, editingId: null, selectedId: tool === "select" ? get().selectedId : null, selectedKind: tool === "select" ? get().selectedKind : null });
  },

  setEditing(id) {
    set({ editingId: id });
  },

  setName(name) {
    set({ name });
  },
}));
