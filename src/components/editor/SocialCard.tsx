"use client";

import Konva from "konva";
import { useRef } from "react";
import { Circle, Group, Image as KImage, Line, Rect, Text } from "react-konva";
import type { SocialNode } from "@/lib/scene/types";
import { SOCIAL_FONT, socialLayout } from "@/lib/social";
import { useEditor } from "@/lib/store";
import { useImage } from "@/lib/useImage";

const LIGHT = {
  bg: "#ffffff",
  border: "#e5e7eb",
  fg: "#18181b",
  sub: "#71717a",
  quoteBg: "#f8fafc",
};
const DARK = {
  bg: "#0b0b12",
  border: "#26262e",
  fg: "#f4f4f5",
  sub: "#a1a1aa",
  quoteBg: "#14141b",
};

export function SocialCard({ node, interactive }: { node: SocialNode; interactive: boolean }) {
  const layout = socialLayout(node);
  const theme = node.theme === "dark" ? DARK : LIGHT;
  const avatarImage = useImage(node.avatar);
  const mediaImage = useImage(node.image);
  const groupRef = useRef<Konva.Group>(null);
  const select = useEditor((s) => s.select);
  const update = useEditor((s) => s.update);
  const beginGesture = useEditor((s) => s.beginGesture);
  const endGesture = useEditor((s) => s.endGesture);

  const pad = layout.padding;
  const avatarSize = Math.round(layout.header * 0.92);
  const nameFont = Math.round(layout.font * 1.05);
  const metaFont = Math.max(11, Math.round(layout.font * 0.84));
  const quoteFont = layout.font * 0.9;
  const textTop = pad + layout.header + layout.gap;
  let cursor = textTop + layout.textHeight;
  const imageTop = node.image ? cursor + layout.gap : 0;
  if (node.image) cursor = imageTop + layout.imageHeight;
  const quoteTop = node.quote ? cursor + layout.gap : 0;
  if (node.quote) cursor = quoteTop + layout.quoteHeight;
  const replyTop = node.reply ? cursor + layout.gap : 0;

  const initials = node.displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

  const mediaScale = mediaImage
    ? Math.max(layout.inner / mediaImage.width, layout.imageHeight / mediaImage.height)
    : 1;
  const mediaWidth = mediaImage ? mediaImage.width * mediaScale : 0;
  const mediaHeight = mediaImage ? mediaImage.height * mediaScale : 0;

  return (
    <Group
      ref={groupRef}
      id={node.id}
      x={node.x}
      y={node.y}
      rotation={node.rotation ?? 0}
      draggable={interactive}
      onMouseDown={(event) => {
        if (!interactive) return;
        event.cancelBubble = true;
        select(node.id, "annotation");
      }}
      onDragStart={() => {
        if (interactive) beginGesture();
      }}
      onDragEnd={(event) => {
        if (!interactive) return;
        const x = Math.round(event.target.x());
        const y = Math.round(event.target.y());
        update(
          (s) => {
            const target = s.annotations.find((item) => item.id === node.id);
            if (target) {
              target.x = x;
              target.y = y;
            }
          },
          { history: false },
        );
        endGesture();
      }}
    >
      <Rect
        width={node.width}
        height={layout.height}
        fill={theme.bg}
        stroke={theme.border}
        strokeWidth={1}
        cornerRadius={20}
        shadowColor="#000000"
        shadowOpacity={0.2}
        shadowBlur={40}
        shadowOffsetY={18}
      />
      <Text
        x={node.width - pad - 80}
        y={pad + 2}
        width={80}
        align="right"
        text={node.platform === "x" ? "X" : "Bluesky"}
        fontFamily={SOCIAL_FONT}
        fontSize={metaFont}
        fill={theme.sub}
        listening={false}
      />
      {avatarImage ? (
        <Group
          clipFunc={(ctx) => {
            ctx.beginPath();
            ctx.arc(
              pad + avatarSize / 2,
              pad + avatarSize / 2,
              avatarSize / 2,
              0,
              Math.PI * 2,
              false,
            );
            ctx.clip();
          }}
        >
          <KImage image={avatarImage} x={pad} y={pad} width={avatarSize} height={avatarSize} />
        </Group>
      ) : (
        <Group>
          <Circle
            x={pad + avatarSize / 2}
            y={pad + avatarSize / 2}
            radius={avatarSize / 2}
            fill="#6aa99b"
          />
          <Text
            x={pad}
            y={pad + avatarSize / 2 - nameFont * 0.55}
            width={avatarSize}
            align="center"
            text={initials}
            fontFamily={SOCIAL_FONT}
            fontSize={nameFont}
            fontStyle="bold"
            fill="#ffffff"
          />
        </Group>
      )}
      <Text
        x={pad + avatarSize + layout.gap * 0.7}
        y={pad + 2}
        width={layout.inner - avatarSize - layout.gap * 0.7 - 30}
        text={node.displayName}
        fontFamily={SOCIAL_FONT}
        fontSize={nameFont}
        fontStyle="bold"
        fill={theme.fg}
        ellipsis
        wrap="noWrap"
        listening={false}
      />
      <Text
        x={pad + avatarSize + layout.gap * 0.7}
        y={pad + nameFont * 1.45}
        width={layout.inner - avatarSize - layout.gap * 0.7 - 30}
        text={[node.handle, node.date].filter(Boolean).join(" · ")}
        fontFamily={SOCIAL_FONT}
        fontSize={metaFont}
        fill={theme.sub}
        ellipsis
        wrap="noWrap"
        listening={false}
      />
      <Text
        x={pad}
        y={textTop}
        width={layout.inner}
        text={node.text}
        fontFamily={SOCIAL_FONT}
        fontSize={layout.font}
        lineHeight={1.45}
        fill={theme.fg}
        listening={false}
      />
      {node.image && mediaImage ? (
        <Group
          x={pad}
          y={imageTop}
          clipX={0}
          clipY={0}
          clipWidth={layout.inner}
          clipHeight={layout.imageHeight}
        >
          <KImage
            image={mediaImage}
            x={(layout.inner - mediaWidth) / 2}
            y={(layout.imageHeight - mediaHeight) / 2}
            width={mediaWidth}
            height={mediaHeight}
          />
          <Rect width={layout.inner} height={layout.imageHeight} stroke={theme.border} strokeWidth={1} />
        </Group>
      ) : null}
      {node.quote ? (
        <Group>
          <Rect
            x={pad}
            y={quoteTop}
            width={layout.inner}
            height={layout.quoteHeight}
            fill={theme.quoteBg}
            stroke={theme.border}
            strokeWidth={1}
            cornerRadius={12}
          />
          <Rect
            x={pad}
            y={quoteTop + 10}
            width={3}
            height={layout.quoteHeight - 20}
            fill="#6aa99b"
            cornerRadius={1.5}
          />
          <Text
            x={pad + quoteFont}
            y={quoteTop + quoteFont * 0.5}
            width={layout.inner - quoteFont * 1.8}
            text={[node.quote.displayName, node.quote.handle].filter(Boolean).join(" ")}
            fontFamily={SOCIAL_FONT}
            fontSize={quoteFont * 0.95}
            fontStyle="bold"
            fill={theme.fg}
            ellipsis
            wrap="noWrap"
            listening={false}
          />
          <Text
            x={pad + quoteFont}
            y={quoteTop + quoteFont * 2}
            width={layout.inner - quoteFont * 1.8}
            text={node.quote.text}
            fontFamily={SOCIAL_FONT}
            fontSize={quoteFont}
            lineHeight={1.4}
            fill={theme.sub}
            listening={false}
          />
        </Group>
      ) : null}
      {node.reply ? (
        <Group>
          <Line
            points={[pad, replyTop - layout.gap * 0.45, pad + layout.inner, replyTop - layout.gap * 0.45]}
            stroke={theme.border}
            strokeWidth={1}
            listening={false}
          />
          <Text
            x={pad}
            y={replyTop}
            text={[node.reply.displayName, node.reply.handle].filter(Boolean).join(" ")}
            fontFamily={SOCIAL_FONT}
            fontSize={metaFont}
            fontStyle="bold"
            fill={theme.fg}
            listening={false}
          />
          <Text
            x={pad}
            y={replyTop + metaFont * 1.5}
            width={layout.inner}
            text={node.reply.text}
            fontFamily={SOCIAL_FONT}
            fontSize={layout.font * 0.9}
            lineHeight={1.4}
            fill={theme.sub}
            listening={false}
          />
        </Group>
      ) : null}
    </Group>
  );
}
