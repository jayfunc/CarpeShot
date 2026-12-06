"use client";

import { useMemo, useState } from "react";
import { Modal, Segmented } from "@/components/ui";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DEVICE_CATEGORIES, DEVICES, applyDeviceShape, type DeviceSpec } from "@/lib/devices";
import { useEditor } from "@/lib/store";
import { fitShots } from "@/lib/scene/ops";
import { useI18n } from "@/lib/i18n";

export function DeviceDialog({
  open,
  onClose,
  shotId,
}: {
  open: boolean;
  onClose: () => void;
  shotId: string;
}) {
  const { t } = useI18n();
  const [category, setCategory] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const update = useEditor((s) => s.update);

  const devices = useMemo(() => {
    const search = query.trim().toLowerCase();
    return DEVICES.filter((device) => {
      if (category !== "all" && device.category !== category) return false;
      if (search && !device.name.toLowerCase().includes(search)) return false;
      return true;
    });
  }, [category, query]);

  const apply = (spec: DeviceSpec) => {
    update((s) => {
      const shot = s.shots.find((item) => item.id === shotId);
      if (!shot) return;
      const targetOrientation = spec.category === "watch" ? "portrait" : orientation;
      applyDeviceShape(shot, spec, targetOrientation);
      fitShots(s);
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("devices.title")}
      subtitle={t("devices.subtitle", { count: DEVICES.length })}
      size="xl"
    >
      <div className="space-y-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <div>
            <ToggleGroup
              type="single"
              value={category}
              onValueChange={(value) => {
                if (value) setCategory(value);
              }}
              className="flex flex-wrap justify-start gap-1"
            >
              {DEVICE_CATEGORIES.map((item) => (
                <ToggleGroupItem
                  key={item.id}
                  value={item.id}
                  className="h-7 rounded-full border-0 bg-muted px-2.5 text-[11px] font-medium text-muted-foreground hover:bg-muted data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                >
                  {t(({ phone: "devices.phones", tablet: "devices.tablets", laptop: "devices.laptops", desktop: "devices.desktops", monitor: "devices.monitors", watch: "devices.watches", tv: "devices.tv" } as const)[item.id as "phone"])}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="ml-auto w-44">
            <Input
              placeholder={t("devices.search")}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-8 text-xs"
            />
          </div>
        </div>

        <div className="w-56">
          <Segmented
            columns={2}
            size="sm"
            value={orientation}
            options={[
              { value: "portrait", label: t("shot.portrait") },
              { value: "landscape", label: t("shot.landscape") },
            ]}
            onChange={setOrientation}
          />
        </div>

        <div className="grid max-h-[52vh] grid-cols-3 gap-2 overflow-y-auto pr-1">
          {devices.map((device) => {
            const landscape = orientation === "landscape" && device.category !== "watch";
            const width = landscape ? 78 : 78 * device.aspect;
            const height = landscape ? 78 * device.aspect : 78;
            return (
              <button
                key={device.id}
                type="button"
                onClick={() => apply(device)}
                className="rounded-xl border border-border p-3 text-left transition-colors duration-150 ease-out hover:border-primary/50 hover:bg-primary/10"
              >
                <div className="flex h-20 items-center justify-center">
                  <div
                    className="flex items-end justify-center rounded-[9px] border-2 border-border bg-gradient-to-br from-[#3a3d42] to-[#24262a] p-[3px] shadow-sm"
                    style={{ width, height }}
                  >
                    <div className="h-full w-full rounded-[6px] bg-gradient-to-br from-[#5f9488]/80 via-[#8aa39b]/70 to-[#c8b089]/70" />
                  </div>
                </div>
                <div className="mt-2 truncate text-xs font-medium text-foreground/90">{device.name}</div>
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground/70">
                  {t(({ phone: "devices.phones", tablet: "devices.tablets", laptop: "devices.laptops", desktop: "devices.desktops", monitor: "devices.monitors", watch: "devices.watches", tv: "devices.tv" } as const)[device.category])}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
