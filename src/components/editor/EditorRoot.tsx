"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CanvasStage, type CanvasHandle } from "./CanvasStage";
import { TimelineBar } from "./TimelineBar";
import { TopBar } from "./TopBar";
import { ToolRail } from "./ToolRail";
import { RightPanel } from "./RightPanel";
import {
  ProjectsDialog,
  SocialDialog,
  StickerDialog,
  TemplatesDialog,
  UrlDialog,
  VideoDialog,
} from "./dialogs";
import { useEditor } from "@/lib/store";
import { demoScene } from "@/lib/scene/defaults";
import { addShot, duplicateAnnotation } from "@/lib/scene/ops";
import { extendTimelineForMaterials } from "@/lib/timeline";
import { LAST_PROJECT_KEY, getProject, putProject } from "@/lib/storage";
import type { SocialPost } from "@/lib/social";
import { loadVideoInfo } from "@/lib/video";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { applyTheme, getStoredTheme, type Theme } from "@/lib/theme";
import { accentForTheme, accentRingForTheme, extractScenePalette } from "@/lib/palette";
import { translate } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n";
import {
  baseName,
  downloadBlob,
  downloadText,
  fileToDataUrl,
  imageSize,
  isTypingTarget,
  uid,
} from "@/lib/utils";
import type { Scene } from "@/lib/scene/types";

export function EditorRoot() {
  const canvasRef = useRef<CanvasHandle>(null);
  const booted = useRef(false);
  const [theme, setTheme] = useState<Theme>(() => getStoredTheme());
  const importRef = useRef<HTMLInputElement>(null);
  const sceneFileRef = useRef<HTMLInputElement>(null);

  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [urlOpen, setUrlOpen] = useState(false);
  const [socialOpen, setSocialOpen] = useState(false);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);

  const scene = useEditor((s) => s.scene);
  const name = useEditor((s) => s.name);
  const projectId = useEditor((s) => s.projectId);
  const language = useEditor((s) => s.language);
  const paletteSignature = useEditor((s) => s.palette.join("|"));
  const paletteShotsSignature = useEditor((s) =>
    s.scene.shots
      .filter((shot) => shot.visible !== false)
      .map((shot) => `${shot.id}:${shot.width}x${shot.height}:${shot.src.slice(-24)}`)
      .join("|"),
  );
  const sceneEpoch = useEditor((s) => s.sceneEpoch);
  const loadScene = useEditor((s) => s.loadScene);

  const tr = (key: MessageKey, vars?: Record<string, string | number>) =>
    translate(useEditor.getState().language, key, vars);

  const showToast = useCallback((message: string) => {
    toast(message);
  }, []);

  const applyCodeParam = useCallback(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    if (!code) return;
    try {
      const decoded = decodeURIComponent(escape(window.atob(code)));
      const state = useEditor.getState();
      let createdId = "";
      state.update(
        (s) => {
          const width = Math.round(s.artboard.width * 0.62);
          const id = uid();
          s.annotations.push({
            id,
            type: "code",
            x: Math.round((s.artboard.width - width) / 2),
            y: Math.round(s.artboard.height * 0.18),
            width,
            code: decoded.slice(0, 20_000),
            language: params.get("lang") ?? "ts",
            fontSize: Math.round(Math.max(14, Math.min(20, width / 46))),
            theme: "midnight",
            showLineNumbers: true,
            diff: false,
          });
          createdId = id;
        },
        { history: true },
      );
      if (createdId) state.select(createdId, "annotation");
      const clean = new URL(window.location.href);
      clean.searchParams.delete("code");
      clean.searchParams.delete("lang");
      window.history.replaceState({}, "", clean.toString());
    } catch {
      console.warn("Could not read the code from the link");
    }
  }, []);

  useEffect(() => {
    document.title = `${name || "Untitled"} — CarpeShot`;
  }, [name]);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    let cancelled = false;
    const shots = useEditor.getState().scene.shots;
    extractScenePalette(shots)
      .then((colors) => {
        if (!cancelled) useEditor.getState().setPalette(colors);
      })
      .catch(() => {
        if (!cancelled) useEditor.getState().setPalette([]);
      });
    return () => {
      cancelled = true;
    };
  }, [paletteShotsSignature, sceneEpoch]);

  useEffect(() => {
    const root = document.documentElement;
    const palette = useEditor.getState().palette;
    if (!palette.length) {
      root.style.removeProperty("--primary");
      root.style.removeProperty("--ring");
      useEditor.getState().setAccent("");
      return;
    }
    const accent = accentForTheme(palette, theme);
    root.style.setProperty("--primary", accent);
    root.style.setProperty("--ring", accentRingForTheme(accent, theme));
    useEditor.getState().setAccent(accent);
  }, [paletteSignature, theme]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let loaded = false;
      try {
        const lastId = localStorage.getItem(LAST_PROJECT_KEY);
        if (lastId) {
          const project = await getProject(lastId);
          if (project) {
            loadScene(project.scene, project.name, project.id);
            loaded = true;
          }
        }
      } catch {
        // ignore and fall back to the demo scene
      }
      if (!cancelled && !loaded) loadScene(demoScene(), "Welcome");
      if (!cancelled) applyCodeParam();
      booted.current = true;
    })();
    return () => {
      cancelled = true;
    };
  }, [loadScene, applyCodeParam]);

  useEffect(() => {
    if (!booted.current) return;
    const timer = window.setTimeout(() => {
      putProject({ id: projectId, name, scene, updatedAt: Date.now() }).catch(() => {});
      try {
        localStorage.setItem(LAST_PROJECT_KEY, projectId);
      } catch {
        // storage may be unavailable in private mode
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [scene, name, projectId]);

  const addImageDataUrl = useCallback(
    async (src: string, imageName: string) => {
      const natural = await imageSize(src);
      const state = useEditor.getState();
      let createdId = "";
      state.update(
        (s) => {
          const shot = addShot(s, src, natural, imageName);
          createdId = shot.id;
        },
        { history: true },
      );
      if (createdId) state.select(createdId, "shot");
    },
    [],
  );

  const importFiles = useCallback(
    async (files: File[]) => {
      for (const file of files) {
        if (file.type.startsWith("video/")) {
          if (file.size > 30 * 1024 * 1024) {
            showToast(tr("toast.videoLimited"));
            continue;
          }
          try {
            const src = await fileToDataUrl(file);
            const info = await loadVideoInfo(src);
            const state = useEditor.getState();
            let createdId = "";
            state.update(
              (s) => {
                const shot = addShot(
                  s,
                  info.poster,
                  { width: info.width, height: info.height },
                  baseName(file.name),
                );
                shot.video = { src, aspect: info.width / info.height, duration: info.duration };
                extendTimelineForMaterials(s);
                createdId = shot.id;
              },
              { history: true },
            );
            if (createdId) state.select(createdId, "shot");
          } catch {
            showToast(tr("toast.couldNotRead", { name: file.name }));
          }
          continue;
        }
        if (!file.type.startsWith("image/")) continue;
        try {
          const src = await fileToDataUrl(file);
          await addImageDataUrl(src, baseName(file.name));
        } catch {
          showToast(tr("toast.couldNotRead", { name: file.name }));
        }
      }
    },
    [addImageDataUrl, showToast],
  );

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (isTypingTarget(event.target)) return;
      const files = Array.from(event.clipboardData?.files ?? []).filter((file) =>
        file.type.startsWith("image/"),
      );
      if (files.length) {
        event.preventDefault();
        importFiles(files);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [importFiles]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; dataUrl?: string } | null;
      if (data?.type === "carpeshot:capture" && typeof data.dataUrl === "string") {
        addImageDataUrl(data.dataUrl, "Captured tab");
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [addImageDataUrl]);

  useEffect(() => {
    try {
      const pending = localStorage.getItem("carpeshot:pending-capture");
      if (pending && pending.startsWith("data:image/")) {
        localStorage.removeItem("carpeshot:pending-capture");
        addImageDataUrl(pending, "Captured tab");
      }
    } catch {
      // ignore storage access errors
    }
  }, [addImageDataUrl]);

  const deleteSelected = useCallback(() => {
    const state = useEditor.getState();
    const id = state.selectedId;
    if (!id) return;
    state.update((s) => {
      s.shots = s.shots.filter((shot) => shot.id !== id);
      s.annotations = s.annotations.filter((node) => node.id !== id);
    });
    state.select(null);
  }, []);

  const duplicateSelected = useCallback(() => {
    const state = useEditor.getState();
    const id = state.selectedId;
    const kind = state.selectedKind;
    if (!id || !kind) return;
    let createdId = "";
    state.update((s) => {
      if (kind === "shot") {
        const shot = s.shots.find((item) => item.id === id);
        if (!shot) return;
        const copy = {
          ...structuredClone(shot),
          id: uid(),
          x: shot.x + 28,
          y: shot.y + 28,
          name: `${shot.name} copy`,
        };
        s.shots.push(copy);
        createdId = copy.id;
      } else {
        const node = s.annotations.find((item) => item.id === id);
        if (!node) return;
        const copy = duplicateAnnotation(node);
        s.annotations.push(copy);
        createdId = copy.id;
      }
    });
    if (createdId) state.select(createdId, kind);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      const state = useEditor.getState();
      const meta = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const inTimeline =
        event.target instanceof Element && event.target.closest("[data-timeline-root]") !== null;
      if (meta && key === "z") {
        event.preventDefault();
        if (event.shiftKey) state.redo();
        else state.undo();
        return;
      }
      if (meta && key === "y") {
        event.preventDefault();
        state.redo();
        return;
      }
      if (meta && key === "d") {
        event.preventDefault();
        duplicateSelected();
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        if (inTimeline) return;
        if (state.selectedId) {
          event.preventDefault();
          deleteSelected();
        }
        return;
      }
      if (event.key === "Escape") {
        state.select(null);
        state.setTool("select");
        return;
      }
      const nudge: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      if (nudge[event.key] && !meta && !event.altKey) {
        const target = event.target instanceof Element ? event.target : null;
        if (
          target?.closest(
            '[role="slider"], [role="menu"], [role="menuitem"], [role="listbox"], [role="option"], [role="dialog"], [role="tab"], [role="tablist"]',
          )
        )
          return;
        if (inTimeline) return;
        if (!state.selectedId || !state.selectedKind || state.editingId) return;
        event.preventDefault();
        const [dx, dy] = nudge[event.key];
        const step = event.shiftKey ? 10 : 1;
        state.update(
          (s) => {
            if (state.selectedKind === "shot") {
              const shot = s.shots.find((item) => item.id === state.selectedId);
              if (shot) {
                shot.x += dx * step;
                shot.y += dy * step;
              }
            } else {
              const node = s.annotations.find((item) => item.id === state.selectedId);
              if (node) {
                node.x += dx * step;
                node.y += dy * step;
              }
            }
          },
          { history: !event.repeat },
        );
        return;
      }
      // Leave Ctrl/Cmd/Alt combos to the browser (Ctrl+V paste, Ctrl+R reload, …).
      if (meta || event.altKey) return;
      const shortcuts: Record<string, () => void> = {
        v: () => state.setTool("select"),
        t: () => state.setTool("text"),
        r: () => state.setTool("rect"),
        o: () => state.setTool("ellipse"),
        a: () => state.setTool("arrow"),
        p: () => state.setTool("pen"),
        b: () => state.setTool("blur"),
        x: () => state.setTool("pixelate"),
      };
      if (inTimeline) return;
      if (shortcuts[key]) {
        event.preventDefault();
        shortcuts[key]();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteSelected, duplicateSelected]);

  const addSticker = useCallback((emoji: string) => {
    const state = useEditor.getState();
    let createdId = "";
    state.update(
      (s) => {
        const size = Math.round(s.artboard.width * 0.13);
        const id = uid();
        s.annotations.push({
          id,
          type: "text",
          x: Math.round(s.artboard.width * 0.42),
          y: Math.round(s.artboard.height * 0.38),
          text: emoji,
          fontSize: size,
          fontFamily:
            "'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif",
          fontWeight: 400,
          color: "#ffffff",
          align: "center",
          width: Math.round(size * 1.5),
        });
        createdId = id;
      },
      { history: true },
    );
    if (createdId) state.select(createdId, "annotation");
  }, []);

  const handleExport = useCallback(
    async (opts: { mime: string; ext: string; longEdge?: number; quality?: number }) => {
      try {
        const blob = await canvasRef.current?.exportImage({
          mime: opts.mime,
          longEdge: opts.longEdge,
          quality: opts.quality,
        });
        if (!blob) throw new Error(tr("toast.canvasNotReady"));
        downloadBlob(blob, `${baseName(useEditor.getState().name)}-${Date.now()}.${opts.ext}`);
        showToast(tr("toast.imageExported"));
      } catch (error) {
        showToast(error instanceof Error ? error.message : tr("toast.exportFailed"));
      }
    },
    [showToast],
  );

  const handleCopy = useCallback(async () => {
    try {
      const blob = await canvasRef.current?.exportImage({ mime: "image/png", longEdge: 4096 });
      if (!blob) throw new Error(tr("toast.canvasNotReady"));
      if (!navigator.clipboard || !("ClipboardItem" in window)) {
        throw new Error("Clipboard images are not supported in this browser");
      }
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      showToast(tr("toast.copied"));
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Copy failed");
    }
  }, [showToast]);

  const handleSaveFile = useCallback(() => {
    const state = useEditor.getState();
    downloadText(JSON.stringify(state.scene, null, 2), `${baseName(state.name)}.carpeshot`);
    showToast(tr("toast.sceneSaved"));
  }, [showToast]);

  const addSocialPost = useCallback((post: SocialPost) => {
    const state = useEditor.getState();
    let createdId = "";
    state.update(
      (s) => {
        const width = Math.max(320, Math.min(660, Math.round(s.artboard.width * 0.56)));
        const id = uid();
        s.annotations.push({
          id,
          type: "social",
          x: Math.round((s.artboard.width - width) / 2),
          y: Math.round(s.artboard.height * 0.14),
          width,
          platform: post.platform,
          displayName: post.displayName,
          handle: post.handle,
          avatar: post.avatar,
          text: post.text,
          date: post.date,
          image: post.image,
          imageAspect: post.imageAspect,
          quote: post.quote,
          reply: post.reply,
          theme: "light",
        });
        createdId = id;
      },
      { history: true },
    );
    if (createdId) state.select(createdId, "annotation");
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  return (
    <TooltipProvider delayDuration={350}>
    <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <TopBar
        theme={theme}
        onToggleTheme={() => setTheme((value) => (value === "dark" ? "light" : "dark"))}
        onTemplates={() => setTemplatesOpen(true)}
        onProjects={() => setProjectsOpen(true)}
        onImportImage={() => importRef.current?.click()}
        onOpenFile={() => sceneFileRef.current?.click()}
        onSaveFile={handleSaveFile}
        onUrl={() => setUrlOpen(true)}
        onSocial={() => setSocialOpen(true)}
        onVideo={() => setVideoOpen(true)}
        onExport={handleExport}
        onCopy={handleCopy}
      />
      <div className="flex min-h-0 flex-1">
        <ToolRail
          onImportImage={() => importRef.current?.click()}
          onStickers={() => setStickerOpen(true)}
        />
        <main className="workspace-grid relative flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <CanvasStage
              ref={canvasRef}
              onFiles={importFiles}
              onImport={() => importRef.current?.click()}
            />
          </div>
          <TimelineBar canvasRef={canvasRef} />
        </main>
        <RightPanel />
      </div>

      <TemplatesDialog open={templatesOpen} onClose={() => setTemplatesOpen(false)} />
      <ProjectsDialog open={projectsOpen} onClose={() => setProjectsOpen(false)} />
      <UrlDialog
        open={urlOpen}
        onClose={() => setUrlOpen(false)}
        onImage={(dataUrl) => addImageDataUrl(dataUrl, "Captured page")}
      />
      <SocialDialog open={socialOpen} onClose={() => setSocialOpen(false)} onPost={addSocialPost} />
      <StickerDialog open={stickerOpen} onClose={() => setStickerOpen(false)} onPick={addSticker} />
      <VideoDialog
        open={videoOpen}
        onClose={() => setVideoOpen(false)}
        projectName={baseName(name)}
        onExport={async (opts) => {
          if (!canvasRef.current) throw new Error(tr("toast.canvasNotReady"));
          return canvasRef.current.exportVideo(opts);
        }}
      />

      <input
        ref={importRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) importFiles(files);
        }}
      />
      <input
        ref={sceneFileRef}
        type="file"
        accept=".carpeshot,application/json"
        className="hidden"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          try {
            const parsed = JSON.parse(await file.text()) as Scene;
            if (!parsed || parsed.version !== 1 || !parsed.artboard || !Array.isArray(parsed.shots)) {
              throw new Error("Not a valid .carpeshot file");
            }
            loadScene(parsed, baseName(file.name));
            showToast(tr("toast.sceneLoaded"));
          } catch (error) {
            showToast(error instanceof Error ? error.message : "Could not open the file");
          }
        }}
      />

      <Toaster position="bottom-center" theme={theme} />
    </div>
    </TooltipProvider>
  );
}
