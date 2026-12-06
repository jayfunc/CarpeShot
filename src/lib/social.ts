export interface SocialPost {
  platform: "x" | "bluesky";
  displayName: string;
  handle: string;
  avatar?: string;
  text: string;
  date: string;
  image?: string;
  imageAspect?: number;
  quote?: { displayName: string; handle: string; text: string };
  reply?: { displayName: string; handle: string; text: string };
}

export const SOCIAL_FONT = "Inter, 'Segoe UI', system-ui, sans-serif";

let measureCtx: CanvasRenderingContext2D | null = null;

export function measureWrappedHeight(
  text: string,
  width: number,
  fontSize: number,
  lineHeight: number,
  fontWeight = 400,
): number {
  if (!measureCtx && typeof document !== "undefined") {
    measureCtx = document.createElement("canvas").getContext("2d");
  }
  let lines = 0;
  for (const paragraph of text.split("\n")) {
    if (!paragraph.trim()) {
      lines += 1;
      continue;
    }
    if (!measureCtx) {
      lines += Math.max(1, Math.ceil((paragraph.length * fontSize * 0.55) / width));
      continue;
    }
    measureCtx.font = `${fontWeight} ${fontSize}px ${SOCIAL_FONT}`;
    const words = paragraph.split(/\s+/);
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (measureCtx.measureText(candidate).width <= width || !line) {
        line = candidate;
      } else {
        lines += 1;
        line = word;
      }
    }
    lines += 1;
  }
  return lines * fontSize * lineHeight;
}

export interface SocialLayout {
  padding: number;
  inner: number;
  font: number;
  header: number;
  gap: number;
  textHeight: number;
  imageHeight: number;
  quoteHeight: number;
  replyHeight: number;
  height: number;
}

export function socialLayout(node: {
  width: number;
  text: string;
  image?: string;
  imageAspect?: number;
  quote?: { text: string };
  reply?: { text: string };
}): SocialLayout {
  const padding = Math.min(34, Math.max(16, node.width * 0.05));
  const inner = node.width - padding * 2;
  const font = Math.min(19, Math.max(13, node.width * 0.032));
  const header = Math.max(44, font * 2.9);
  const gap = font * 0.9;
  const textHeight = measureWrappedHeight(node.text, inner, font, 1.45);
  const imageHeight = node.image
    ? Math.min(inner / (node.imageAspect && node.imageAspect > 0.2 ? node.imageAspect : 1.7), inner * 1.15)
    : 0;
  const quoteFont = font * 0.9;
  const quoteHeight = node.quote
    ? measureWrappedHeight(node.quote.text, inner - quoteFont, quoteFont, 1.4) + quoteFont * 2.6
    : 0;
  const replyFont = font * 0.9;
  const replyHeight = node.reply
    ? measureWrappedHeight(node.reply.text, inner, replyFont, 1.4) + replyFont * 2.2
    : 0;
  const height =
    padding * 2 +
    header +
    gap +
    textHeight +
    (imageHeight ? gap + imageHeight : 0) +
    (quoteHeight ? gap + quoteHeight : 0) +
    (replyHeight ? gap + replyHeight : 0);
  return { padding, inner, font, header, gap, textHeight, imageHeight, quoteHeight, replyHeight, height };
}
