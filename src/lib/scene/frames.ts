import type { FrameKind } from "./types";

export type FrameStyle = "none" | "chrome" | "windows";

export function frameStyleOf(frame: FrameKind): FrameStyle {
  switch (frame) {
    case "chrome":
    case "chrome-dark":
      return "chrome";
    case "windows":
    case "windows-dark":
      return "windows";
    default:
      return "none";
  }
}

export function frameKindOf(style: FrameStyle, dark: boolean): FrameKind {
  if (style === "none") return "none";
  return `${style}${dark ? "-dark" : ""}` as FrameKind;
}
