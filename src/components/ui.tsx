"use client";

import { useId, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Diamond, Square } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

type BtnVariant = "primary" | "soft" | "ghost" | "outline" | "danger";

const variantMap: Record<BtnVariant, "default" | "secondary" | "ghost" | "outline"> = {
  primary: "default",
  soft: "secondary",
  ghost: "ghost",
  outline: "outline",
  danger: "ghost",
};

export function Btn({
  variant = "ghost",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  return (
    <Button
      variant={variantMap[variant]}
      className={cn(
        "h-9 gap-1.5 px-3",
        variant === "primary" &&
          "border-transparent bg-primary text-primary-foreground shadow-sm hover:bg-primary/90",
        variant === "danger" && "text-destructive hover:bg-destructive/10 hover:text-red-700",
        className,
      )}
      {...props}
    />
  );
}

export function IconBtn({
  label,
  className,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  const button = (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      disabled={disabled}
      className={cn("h-9 w-9 text-muted-foreground hover:text-foreground", className)}
      {...props}
    />
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {disabled ? <span className="inline-flex">{button}</span> : button}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function PanelSection({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="relative isolate rounded-xl bg-card ring-1 ring-inset ring-border/60">
      <div className="sticky top-0 z-10 flex min-h-10 items-center justify-between gap-2 rounded-t-xl bg-muted px-3 py-2">
        <h2 id={titleId} className="text-xs font-semibold text-foreground">{title}</h2>
        {action}
      </div>
      <div className="p-3">{children}</div>
    </section>
  );
}

export function KeyframeHint({ discrete = false }: { discrete?: boolean }) {
  const { t } = useI18n();
  const hint = t(discrete ? "shot.discreteKeyframeHint" : "shot.keyframeHint");
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          role="img"
          aria-label={hint}
          className="inline-flex shrink-0"
        >
          {discrete ? (
            <Square aria-hidden="true" className="h-2.5 w-2.5 text-primary" />
          ) : (
            <Diamond aria-hidden="true" className="h-2.5 w-2.5 text-primary" />
          )}
        </span>
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}

export function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = "",
  animatable = false,
  onChange,
  onGestureStart,
  onGestureEnd,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  animatable?: boolean;
  onChange: (value: number) => void;
  onGestureStart?: () => void;
  onGestureEnd?: () => void;
}) {
  return (
    <div className="block">
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="flex items-center gap-1 text-muted-foreground">
          {label}
          {animatable ? <KeyframeHint /> : null}
        </span>
        <span className="tabular-nums text-muted-foreground/70">
          {Math.round(value * 100) / 100}
          {suffix}
        </span>
      </div>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        onPointerDown={onGestureStart}
        onPointerUp={onGestureEnd}
        onValueChange={(values) => onChange(values[0] ?? value)}
        className="py-1"
      />
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  columns = 2,
  size = "md",
}: {
  value: T;
  options: Array<{ value: T; label: ReactNode }>;
  onChange: (value: T) => void;
  columns?: number;
  size?: "sm" | "md";
}) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as T);
      }}
      className="grid w-full gap-1.5"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          className={cn(
            "flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-card text-center font-normal text-muted-foreground shadow-none hover:border-foreground/20 hover:bg-muted/60 data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:font-medium data-[state=on]:text-primary",
            size === "sm" ? "h-8 px-2 text-xs" : "h-9 px-2.5 text-sm",
          )}
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  size?: "md" | "xl";
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        className={cn(
          "flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0",
          size === "xl" ? "sm:max-w-3xl" : "sm:max-w-lg",
        )}
      >
        <DialogHeader className="border-b border-border/60 px-5 py-4 pr-12 text-left">
          <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
          {subtitle ? (
            <DialogDescription className="text-xs">{subtitle}</DialogDescription>
          ) : null}
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
