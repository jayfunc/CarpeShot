"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import {
  ChevronDown,
  Copy,
  Download,
  FileImage,
  Film,
  FolderOpen,
  Globe,
  LayoutTemplate,
  MessageSquare,
  Moon,
  Redo2,
  Sun,
  Undo2,
  Upload,
} from "lucide-react";
import { useEditor } from "@/lib/store";
import { useI18n } from "@/lib/i18n";
import { Btn, IconBtn } from "@/components/ui";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function MenuAction({
  icon,
  label,
  hint,
  onSelect,
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
  onSelect: () => void;
}) {
  return (
    <DropdownMenuItem onSelect={onSelect} className="gap-2.5 px-3 py-2 text-sm">
      <span className="flex h-4 w-4 items-center justify-center text-muted-foreground/70">
        {icon}
      </span>
      <span className="flex-1">{label}</span>
      {hint ? <span className="text-[11px] text-muted-foreground/70">{hint}</span> : null}
    </DropdownMenuItem>
  );
}

export interface TopBarProps {
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onTemplates: () => void;
  onProjects: () => void;
  onImportImage: () => void;
  onOpenFile: () => void;
  onSaveFile: () => void;
  onUrl: () => void;
  onSocial: () => void;
  onVideo: () => void;
  onExport: (opts: { mime: string; ext: string; longEdge?: number; quality?: number }) => void;
  onCopy: () => void;
}

export function TopBar(props: TopBarProps) {
  const { language, t } = useI18n();
  const name = useEditor((s) => s.name);
  const setName = useEditor((s) => s.setName);
  const setLanguage = useEditor((s) => s.setLanguage);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const artboard = useEditor((s) => s.scene.artboard);
  const twoX = Math.round(Math.max(artboard.width, artboard.height) * 2);

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border/70 bg-card/95 px-3 backdrop-blur">
      <div className="flex items-center gap-2 pr-1">
        <Image src="/icon.svg" width={32} height={32} alt="" unoptimized className="h-8 w-8" />
        <span className="text-sm font-semibold tracking-tight text-foreground">CarpeShot</span>
      </div>

      <div className="mx-1 h-5 w-px bg-border" />

      <Input
        value={name}
        onChange={(event) => setName(event.target.value)}
        className="h-8 w-44 border-transparent bg-transparent px-2 text-sm font-medium text-foreground/90 shadow-none hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-1 focus-visible:ring-foreground/20"
        aria-label={t("top.projectName")}
      />

      <div className="flex items-center gap-0.5">
        <IconBtn label={t("top.undo")} onClick={undo} disabled={!canUndo}>
          <Undo2 className="h-4 w-4" />
        </IconBtn>
        <IconBtn label={t("top.redo")} onClick={redo} disabled={!canRedo}>
          <Redo2 className="h-4 w-4" />
        </IconBtn>
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <Btn
              variant="ghost"
              className="h-9 px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              aria-label={t("top.language")}
              onClick={() => setLanguage(language === "en" ? "zh" : "en")}
            >
              {language === "en" ? "中文" : "EN"}
            </Btn>
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("top.language")}</TooltipContent>
        </Tooltip>
        <IconBtn
          label={props.theme === "dark" ? t("top.themeLight") : t("top.themeDark")}
          onClick={props.onToggleTheme}
        >
          {props.theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </IconBtn>
        <Btn variant="ghost" className="h-9" onClick={props.onTemplates}>
          <LayoutTemplate className="h-4 w-4" />
          {t("top.templates")}
        </Btn>
        <Btn variant="ghost" className="h-9" onClick={props.onProjects}>
          <FolderOpen className="h-4 w-4" />
          {t("top.projects")}
        </Btn>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Btn variant="ghost" className="h-9">
              {t("top.file")}
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground/70" />
            </Btn>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <MenuAction
              icon={<Upload className="h-4 w-4" />}
              label={t("top.importImage")}
              onSelect={props.onImportImage}
            />
            <MenuAction
              icon={<FolderOpen className="h-4 w-4" />}
              label={t("top.openScene")}
              onSelect={props.onOpenFile}
            />
            <MenuAction
              icon={<Download className="h-4 w-4" />}
              label={t("top.saveScene")}
              onSelect={props.onSaveFile}
            />
            <DropdownMenuSeparator />
            <MenuAction
              icon={<Globe className="h-4 w-4" />}
              label={t("top.captureUrl")}
              onSelect={props.onUrl}
            />
            <MenuAction
              icon={<MessageSquare className="h-4 w-4" />}
              label={t("top.importPost")}
              onSelect={props.onSocial}
            />
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Btn variant="primary" className="h-9">
              {t("top.export")}
              <ChevronDown className="h-3.5 w-3.5 opacity-80" />
            </Btn>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <MenuAction
              icon={<FileImage className="h-4 w-4" />}
              label="PNG"
              hint={`${artboard.width}×${artboard.height}`}
              onSelect={() =>
                props.onExport({
                  mime: "image/png",
                  ext: "png",
                  longEdge: Math.max(artboard.width, artboard.height),
                })
              }
            />
            <MenuAction
              icon={<FileImage className="h-4 w-4" />}
              label="PNG · 2x"
              onSelect={() => props.onExport({ mime: "image/png", ext: "png", longEdge: twoX })}
            />
            <MenuAction
              icon={<FileImage className="h-4 w-4" />}
              label="PNG · 4K"
              onSelect={() => props.onExport({ mime: "image/png", ext: "png", longEdge: 4096 })}
            />
            <MenuAction
              icon={<FileImage className="h-4 w-4" />}
              label="PNG · 6K"
              onSelect={() => props.onExport({ mime: "image/png", ext: "png", longEdge: 6144 })}
            />
            <MenuAction
              icon={<FileImage className="h-4 w-4" />}
              label="JPG · 4K"
              onSelect={() =>
                props.onExport({ mime: "image/jpeg", ext: "jpg", longEdge: 4096, quality: 0.92 })
              }
            />
            <MenuAction
              icon={<FileImage className="h-4 w-4" />}
              label="WebP · 4K"
              onSelect={() => props.onExport({ mime: "image/webp", ext: "webp", longEdge: 4096 })}
            />
            <DropdownMenuSeparator />
            <MenuAction
              icon={<Copy className="h-4 w-4" />}
              label={t("top.copyImage")}
              onSelect={props.onCopy}
            />
            <MenuAction
              icon={<Film className="h-4 w-4" />}
              label={t("top.mp4")}
              onSelect={props.onVideo}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
