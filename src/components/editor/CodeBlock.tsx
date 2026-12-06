"use client";

import { Circle, Group, Rect, Text } from "react-konva";
import type { CodeNode } from "@/lib/scene/types";
import {
  CODE_FONT,
  codeLayout,
  monoCharWidth,
  resolveTheme,
  tokenizeLine,
} from "@/lib/code";

export function CodeBlock({ node }: { node: CodeNode }) {
  const layout = codeLayout(node);
  const theme = resolveTheme(node.theme);
  const fontFamily = node.fontFamily ?? CODE_FONT;
  const charWidth = monoCharWidth(node.fontSize, fontFamily);
  const tokenStart = layout.padding + layout.gutter + layout.marker;

  return (
    <Group>
      <Rect
        width={node.width}
        height={layout.height}
        fill={theme.bg}
        cornerRadius={16}
        stroke={theme.header}
        strokeWidth={1}
        shadowColor="#000000"
        shadowOpacity={0.22}
        shadowBlur={48}
        shadowOffsetY={20}
      />
      <Rect width={node.width} height={layout.header} fill={theme.header} cornerRadius={[16, 16, 0, 0]} />
      {["#ff5f57", "#febc2e", "#28c840"].map((color, index) => (
        <Circle
          key={color}
          x={layout.padding + index * 18}
          y={layout.header / 2}
          radius={5}
          fill={color}
          listening={false}
        />
      ))}
      <Text
        x={node.width - layout.padding - 160}
        y={layout.header / 2 - 6}
        width={160}
        align="right"
        text={node.language.toUpperCase()}
        fontSize={12}
        fontFamily={fontFamily}
        fill={theme.dim}
        listening={false}
      />
      <Group
        clipX={0}
        clipY={layout.header}
        clipWidth={node.width}
        clipHeight={layout.height - layout.header}
        listening={false}
      >
        {layout.lines.map((raw, lineIndex) => {
          const y = layout.codeTop + lineIndex * layout.lineHeight;
          const isAdd = Boolean(node.diff) && raw.startsWith("+");
          const isRemove = Boolean(node.diff) && raw.startsWith("-");
          const content = isAdd || isRemove ? raw.slice(1) : raw;
          const tokens = tokenizeLine(content, theme, node.language);
          let cursor = tokenStart;
          return (
            <Group key={lineIndex}>
              {isAdd ? (
                <Rect
                  x={layout.padding * 0.4}
                  y={y - layout.lineHeight * 0.12}
                  width={node.width - layout.padding * 0.8}
                  height={layout.lineHeight}
                  fill={theme.diffAddBg}
                  cornerRadius={3}
                />
              ) : null}
              {isRemove ? (
                <Rect
                  x={layout.padding * 0.4}
                  y={y - layout.lineHeight * 0.12}
                  width={node.width - layout.padding * 0.8}
                  height={layout.lineHeight}
                  fill={theme.diffRemoveBg}
                  cornerRadius={3}
                />
              ) : null}
              {node.showLineNumbers ? (
                <Text
                  x={layout.padding}
                  y={y}
                  width={layout.gutter - node.fontSize * 0.5}
                  align="right"
                  text={String(lineIndex + 1)}
                  fontFamily={fontFamily}
                  fontSize={node.fontSize * 0.82}
                  fill={theme.gutter}
                  listening={false}
                />
              ) : null}
              {isAdd || isRemove ? (
                <Text
                  x={layout.padding + layout.gutter}
                  y={y}
                  text={isAdd ? "+" : "-"}
                  fontFamily={fontFamily}
                  fontSize={node.fontSize}
                  fill={isAdd ? theme.diffAddText : theme.diffRemoveText}
                  listening={false}
                />
              ) : null}
              {tokens.map((token, tokenIndex) => {
                const x = cursor;
                cursor += token.text.length * charWidth;
                return (
                  <Text
                    key={tokenIndex}
                    x={x}
                    y={y}
                    text={token.text}
                    fontFamily={fontFamily}
                    fontSize={node.fontSize}
                    fill={token.color}
                    listening={false}
                  />
                );
              })}
            </Group>
          );
        })}
      </Group>
    </Group>
  );
}
