"use client";

import { useEffect, useState } from "react";
import { Film, FolderOpen, Loader2, Plus, Trash2 } from "lucide-react";
import { Btn, Modal, Segmented } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useEditor } from "@/lib/store";
import { TEMPLATES, applyTemplate, type Template } from "@/lib/scene/templates";
import { backgroundCss } from "@/lib/scene/defaults";
import { LAST_PROJECT_KEY, listProjects, removeProject, type StoredProject } from "@/lib/storage";
import type { SocialPost } from "@/lib/social";
import { useI18n } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n";
import { downloadBlob, formatWhen } from "@/lib/utils";

export function TemplatesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const update = useEditor((s) => s.update);
  const [category, setCategory] = useState<"All" | Template["category"]>("All");
  const categories: Array<"All" | Template["category"]> = ["All", "Screenshot", "Social", "Code", "Device"];
  const visible = TEMPLATES.filter((template) => category === "All" || template.category === category);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("templates.title")}
      subtitle={t("templates.subtitle")}
      size="xl"
    >
      <div className="px-5 pt-4">
        <ToggleGroup
          type="single"
          value={category}
          onValueChange={(value) => {
            if (value) setCategory(value as "All" | Template["category"]);
          }}
          className="flex flex-wrap gap-1.5"
        >
          {categories.map((item) => (
            <ToggleGroupItem
              key={item}
              value={item}
              className="h-7 rounded-full border-0 bg-muted px-3 text-xs font-medium text-muted-foreground hover:bg-muted data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              {t(({ All: "templates.all", Screenshot: "templates.screenshot", Social: "templates.social", Code: "templates.code", Device: "templates.device" } as const)[item])}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div className="grid grid-cols-3 gap-4 p-5">
        {visible.map((template) => (
          <button
            key={template.id}
            type="button"
            className="group text-left"
            onClick={() => {
              update((s) => applyTemplate(s, template));
              onClose();
            }}
          >
            <div
              className="relative flex h-28 items-center justify-center overflow-hidden rounded-xl border border-border/70 transition-shadow duration-150 ease-out group-hover:shadow-md"
              style={{ background: backgroundCss(template.background) }}
            >
              <div className="h-3/5 w-4/5 rounded-md bg-card/95 shadow-lg ring-1 ring-black/5" />
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xs font-medium text-foreground/90">{t(`tpl.${template.id}` as MessageKey)}</span>
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground/70">
                {t(({ Screenshot: "templates.screenshot", Social: "templates.social", Code: "templates.code", Device: "templates.device" } as const)[template.category])}
              </span>
            </div>
          </button>
        ))}
      </div>
    </Modal>
  );
}

export function ProjectsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const [projects, setProjects] = useState<StoredProject[] | null>(null);
  const loadScene = useEditor((s) => s.loadScene);
  const newProject = useEditor((s) => s.newProject);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    listProjects()
      .then((items) => {
        if (!cancelled) setProjects(items);
      })
      .catch(() => {
        if (!cancelled) setProjects([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("projects.title")}
      subtitle={t("projects.subtitle")}
    >
      <div className="p-5">
        <Btn
          variant="outline"
          className="mb-4 w-full"
          onClick={() => {
            newProject();
            localStorage.removeItem(LAST_PROJECT_KEY);
            onClose();
          }}
        >
          <Plus className="h-4 w-4" /> {t("projects.new")}
        </Btn>
        {projects === null ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground/70">
            <Loader2 className="h-4 w-4 animate-spin" /> {t("common.loading")}
          </div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-8 text-sm text-muted-foreground/70">
            <FolderOpen className="h-5 w-5" />
            {t("projects.none")}
          </div>
        ) : (
          <ul className="space-y-1">
            {projects.map((project) => (
              <li
                key={project.id}
                className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-muted/60"
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => {
                    loadScene(project.scene, project.name, project.id);
                    onClose();
                  }}
                >
                  <div className="truncate text-sm font-medium text-foreground">{project.name}</div>
                  <div className="text-[11px] text-muted-foreground/70">
                    {formatWhen(project.updatedAt)} · {t(project.scene.shots.length === 1 ? "projects.screenshotCount" : "projects.screenshotCountPlural", { count: project.scene.shots.length })}
                  </div>
                </button>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("projects.delete")}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground/70 hover:bg-destructive/10 hover:text-destructive"
                      onClick={async () => {
                        await removeProject(project.id);
                        setProjects((items) =>
                          items ? items.filter((item) => item.id !== project.id) : items,
                        );
                        if (localStorage.getItem(LAST_PROJECT_KEY) === project.id) {
                          localStorage.removeItem(LAST_PROJECT_KEY);
                        }
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>{t("projects.delete")}</TooltipContent>
                </Tooltip>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

export function UrlDialog({
  open,
  onClose,
  onImage,
}: {
  open: boolean;
  onClose: () => void;
  onImage: (dataUrl: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const [url, setUrl] = useState("https://");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        dataUrl?: string;
        error?: string;
        code?: string;
      };
      if (!response.ok || !data.dataUrl) {
        throw new Error(
          data.error ??
            t("url.error"),
        );
      }
      await onImage(data.dataUrl);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("url.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("url.title")}
      subtitle={t("url.subtitle")}
    >
      <div className="space-y-3 p-5">
        <Input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !busy) submit();
          }}
          placeholder={t("url.placeholder")}
          autoFocus
        />
        {error ? (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs leading-relaxed text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex items-center justify-between">
          <p className="text-[11px] leading-relaxed text-muted-foreground/70">
            {t("url.setupHint")} <code className="rounded bg-muted px-1 py-0.5">npm run capture:setup</code>
          </p>
          <Btn variant="primary" onClick={submit} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {busy ? t("url.capturing") : t("url.capture")}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

export function SocialDialog({
  open,
  onClose,
  onPost,
}: {
  open: boolean;
  onClose: () => void;
  onPost: (post: SocialPost) => void;
}) {
  const { t } = useI18n();
  const [url, setUrl] = useState("");
  const [includeReplies, setIncludeReplies] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim(), includeReplies }),
      });
      const data = (await response.json().catch(() => ({}))) as SocialPost & { error?: string };
      if (!response.ok) throw new Error(data.error ?? t("socialDialog.error"));
      onPost(data);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("socialDialog.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("socialDialog.title")}
      subtitle={t("socialDialog.subtitle")}
    >
      <div className="space-y-3 p-5">
        <Input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !busy) submit();
          }}
          placeholder={t("socialDialog.placeholder")}
          autoFocus
        />
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">{t("socialDialog.includeReply")}</span>
          <Switch checked={includeReplies} onCheckedChange={setIncludeReplies} />
        </div>
        {error ? (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs leading-relaxed text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex items-center justify-between">
          <p className="max-w-[60%] text-[11px] leading-relaxed text-muted-foreground/70">
            {t("socialDialog.hint")}
          </p>
          <Btn variant="primary" onClick={submit} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {busy ? t("socialDialog.importing") : t("socialDialog.import")}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

export function StickerDialog({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (emoji: string) => void;
}) {
  const { t } = useI18n();
  const stickers = [
    "✨", "🚀", "🔥", "💡", "🎉", "👀", "💜", "⭐",
    "✅", "❗", "💯", "🫶", "📌", "🧠", "⚡", "🌈",
    "🎯", "🛠️", "📈", "🤝", "🙌", "😍", "🤯", "🧩",
    "🪄", "🖤", "❤️", "🔖", "🏆", "🌟", "🎨", "📸",
  ];
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("sticker.title")}
      subtitle={t("sticker.subtitle")}
    >
      <div className="grid grid-cols-8 gap-1 p-5">
        {stickers.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => {
              onPick(emoji);
              onClose();
            }}
            className="flex h-10 items-center justify-center rounded-lg text-2xl transition-colors duration-150 ease-out hover:bg-muted"
          >
            {emoji}
          </button>
        ))}
      </div>
    </Modal>
  );
}

export function VideoDialog({
  open,
  onClose,
  onExport,
  projectName,
}: {
  open: boolean;
  onClose: () => void;
  onExport: (opts: {
    longEdge: number;
    duration: number;
    fps: number;
    preset: "float" | "drift" | "zoom" | "pan" | "rotate" | "slide";
    format: "mp4" | "webm";
    onProgress?: (progress: number) => void;
  }) => Promise<Blob>;
  projectName: string;
}) {
  const { t } = useI18n();
  const [size, setSize] = useState<"1920" | "2560">("1920");
  const [duration, setDuration] = useState<"3" | "4" | "5">("4");
  const [fps, setFps] = useState<"30" | "60">("30");
  const [format, setFormat] = useState<"mp4" | "webm">("mp4");
  const [preset, setPreset] = useState<"float" | "drift" | "zoom" | "pan" | "rotate" | "slide">(
    "float",
  );
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");

  const run = async () => {
    setBusy(true);
    setProgress(0);
    setError("");
    try {
      const blob = await onExport({
        longEdge: Number(size),
        duration: Number(duration),
        fps: Number(fps),
        preset,
        format,
        onProgress: (value) => setProgress(value),
      });
      downloadBlob(blob, `${projectName || "carpeshot"}.${format}`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("video.failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("video.title")}
      subtitle={t("video.subtitle")}
    >
      <div className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
              {t("video.resolution")}
            </div>
            <Segmented
              columns={2}
              value={size}
              options={[
                { value: "1920", label: "1080p" },
                { value: "2560", label: "2K" },
              ]}
              onChange={setSize}
            />
          </div>
          <div>
            <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
              {t("video.fps")}
            </div>
            <Segmented
              columns={2}
              value={fps}
              options={[
                { value: "30", label: "30 fps" },
                { value: "60", label: "60 fps" },
              ]}
              onChange={setFps}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
              {t("video.duration")}
            </div>
            <Segmented
              columns={3}
              value={duration}
              options={[
                { value: "3", label: "3s" },
                { value: "4", label: "4s" },
                { value: "5", label: "5s" },
              ]}
              onChange={setDuration}
            />
          </div>
          <div>
            <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
              {t("video.format")}
            </div>
            <Segmented
              columns={2}
              value={format}
              options={[
                { value: "mp4", label: "MP4" },
                { value: "webm", label: "WebM" },
              ]}
              onChange={setFormat}
            />
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
            {t("video.motion")}
          </div>
          <Segmented
            columns={3}
            value={preset}
            options={[
              { value: "float", label: t("video.float") },
              { value: "drift", label: t("video.drift") },
              { value: "zoom", label: t("video.zoom") },
              { value: "pan", label: t("video.pan") },
              { value: "rotate", label: t("video.rotate") },
              { value: "slide", label: t("video.slide") },
            ]}
            onChange={setPreset}
          />
        </div>
        {busy ? (
          <Progress value={Math.round(progress * 100)} className="h-1.5" />
        ) : null}
        {error ? (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs leading-relaxed text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Btn variant="outline" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </Btn>
          <Btn variant="primary" onClick={run} disabled={busy}>
            <Film className="h-4 w-4" />
            {busy ? t("video.rendering", { percent: Math.round(progress * 100) }) : t("video.export", { format: format.toUpperCase() })}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}
