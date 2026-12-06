"use client";

import type { LucideIcon } from "lucide-react";
import {
  ArrowUpRight,
  Blend,
  Circle,
  Grid3X3,
  ImagePlus,
  MousePointer2,
  Pencil,
  Square,
  Sticker,
  Type as TypeIcon,
} from "lucide-react";
import type { Tool } from "@/lib/scene/types";
import { useEditor } from "@/lib/store";
import { useI18n } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const TOOLS: Array<{ tool: Tool; label: MessageKey; icon: LucideIcon }> = [
  { tool: "select", label: "rail.select", icon: MousePointer2 },
  { tool: "text", label: "rail.text", icon: TypeIcon },
  { tool: "rect", label: "rail.rect", icon: Square },
  { tool: "ellipse", label: "rail.ellipse", icon: Circle },
  { tool: "arrow", label: "rail.arrow", icon: ArrowUpRight },
  { tool: "pen", label: "rail.draw", icon: Pencil },
  { tool: "blur", label: "rail.blur", icon: Blend },
  { tool: "pixelate", label: "rail.pixelate", icon: Grid3X3 },
];

export function ToolRail({
  onImportImage,
  onStickers,
}: {
  onImportImage: () => void;
  onStickers: () => void;
}) {
  const { t } = useI18n();
  const tool = useEditor((s) => s.tool);
  const setTool = useEditor((s) => s.setTool);

  return (
    <div className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-border/70 bg-card py-3">
      {TOOLS.map((item) => (
        <Tooltip key={item.tool}>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t(item.label)}
              onClick={() => setTool(item.tool)}
              className={cn(
                "h-9 w-9",
                tool === item.tool
                  ? "bg-primary/10 text-primary ring-1 ring-primary/25 hover:bg-primary/10"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <item.icon className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">{t(item.label)}</TooltipContent>
        </Tooltip>
      ))}
      <div className="my-2 h-px w-6 bg-zinc-200" />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("rail.addImage")}
            onClick={onImportImage}
            className="h-9 w-9 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ImagePlus className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">{t("rail.addImage")}</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("rail.stickers")}
            onClick={onStickers}
            className="h-9 w-9 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Sticker className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">{t("rail.stickers")}</TooltipContent>
      </Tooltip>
    </div>
  );
}
