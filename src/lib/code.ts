import type { CodeNode } from "@/lib/scene/types";
import { CODE_FONTS, fontStack } from "@/lib/fonts";

export const CODE_FONT = fontStack(CODE_FONTS, "jetbrains");

export interface CodeTheme {
  bg: string;
  header: string;
  text: string;
  keyword: string;
  string: string;
  comment: string;
  number: string;
  punctuation: string;
  dim: string;
  gutter: string;
  diffAddBg: string;
  diffRemoveBg: string;
  diffAddText: string;
  diffRemoveText: string;
}

export type CodeThemeId = "midnight" | "graphite" | "paper" | "solarized";

export const CODE_THEME_OPTIONS: Array<{ id: CodeThemeId; label: string }> = [
  { id: "midnight", label: "Midnight" },
  { id: "graphite", label: "Graphite" },
  { id: "paper", label: "Paper" },
  { id: "solarized", label: "Solar" },
];

export const CODE_THEMES: Record<CodeThemeId, CodeTheme> = {
  midnight: {
    bg: "#0b0b12",
    header: "#12121a",
    text: "#e4e4e7",
    keyword: "#c084fc",
    string: "#86efac",
    comment: "#71717a",
    number: "#fbbf24",
    punctuation: "#a1a1aa",
    dim: "#8b8ba3",
    gutter: "#4b4b5c",
    diffAddBg: "rgba(34,197,94,0.16)",
    diffRemoveBg: "rgba(239,68,68,0.16)",
    diffAddText: "#86efac",
    diffRemoveText: "#fca5a5",
  },
  graphite: {
    bg: "#1b1b1f",
    header: "#232329",
    text: "#e7e7ea",
    keyword: "#f472b6",
    string: "#a3e635",
    comment: "#717179",
    number: "#fbbf24",
    punctuation: "#a1a1aa",
    dim: "#8b8b96",
    gutter: "#55555f",
    diffAddBg: "rgba(34,197,94,0.16)",
    diffRemoveBg: "rgba(239,68,68,0.16)",
    diffAddText: "#a3e635",
    diffRemoveText: "#fca5a5",
  },
  paper: {
    bg: "#ffffff",
    header: "#f8fafc",
    text: "#1e293b",
    keyword: "#7c3aed",
    string: "#059669",
    comment: "#94a3b8",
    number: "#b45309",
    punctuation: "#64748b",
    dim: "#64748b",
    gutter: "#cbd5e1",
    diffAddBg: "rgba(16,185,129,0.12)",
    diffRemoveBg: "rgba(239,68,68,0.1)",
    diffAddText: "#047857",
    diffRemoveText: "#b91c1c",
  },
  solarized: {
    bg: "#fdf6e3",
    header: "#eee8d5",
    text: "#586e75",
    keyword: "#859900",
    string: "#2aa198",
    comment: "#93a1a1",
    number: "#b58900",
    punctuation: "#657b83",
    dim: "#93a1a1",
    gutter: "#c9bfa4",
    diffAddBg: "rgba(133,153,0,0.14)",
    diffRemoveBg: "rgba(220,50,47,0.12)",
    diffAddText: "#859900",
    diffRemoveText: "#dc322f",
  },
};

export function resolveTheme(id: string): CodeTheme {
  if (id === "dark") return CODE_THEMES.midnight;
  if (id === "light") return CODE_THEMES.paper;
  return CODE_THEMES[id as CodeThemeId] ?? CODE_THEMES.midnight;
}

export function themeIdOf(id: string): CodeThemeId {
  if (id === "dark") return "midnight";
  if (id === "light") return "paper";
  if (id in CODE_THEMES) return id as CodeThemeId;
  return "midnight";
}

interface LanguageSpec {
  keywords: Set<string>;
  comment: RegExp | null;
}

const JS_KEYWORDS = [
  "const", "let", "var", "function", "return", "if", "else", "for", "while", "do",
  "switch", "case", "break", "continue", "import", "from", "export", "default",
  "class", "new", "await", "async", "try", "catch", "throw", "typeof", "instanceof",
  "in", "of", "type", "interface", "enum", "extends", "implements", "public",
  "private", "protected", "static", "readonly", "as", "true", "false", "null",
  "undefined", "void", "this",
];

const LANGUAGES: Record<string, LanguageSpec> = {
  js: { keywords: new Set(JS_KEYWORDS), comment: /\/\/[^\n]*/ },
  ts: { keywords: new Set(JS_KEYWORDS), comment: /\/\/[^\n]*/ },
  python: {
    keywords: new Set([
      "def", "class", "return", "if", "elif", "else", "for", "while", "import",
      "from", "as", "with", "lambda", "None", "True", "False", "and", "or", "not",
      "in", "is", "try", "except", "finally", "raise", "yield", "async", "await",
      "pass", "break", "continue", "global", "nonlocal", "self",
    ]),
    comment: /#[^\n]*/,
  },
  go: {
    keywords: new Set([
      "package", "import", "func", "return", "if", "else", "for", "range", "var",
      "const", "struct", "interface", "map", "chan", "go", "defer", "select", "case",
      "switch", "type", "nil", "true", "false", "break", "continue", "fallthrough",
    ]),
    comment: /\/\/[^\n]*/,
  },
  rust: {
    keywords: new Set([
      "fn", "let", "mut", "if", "else", "match", "for", "while", "loop", "return",
      "use", "mod", "pub", "struct", "enum", "impl", "trait", "where", "self", "Self",
      "Some", "None", "Ok", "Err", "true", "false", "async", "await", "move", "ref",
      "as", "in", "const", "static",
    ]),
    comment: /\/\/[^\n]*/,
  },
  sql: {
    keywords: new Set([
      "select", "from", "where", "join", "left", "right", "inner", "outer", "on",
      "group", "by", "order", "limit", "insert", "into", "values", "update", "set",
      "delete", "create", "table", "as", "and", "or", "not", "null", "having",
      "distinct", "offset", "union",
    ]),
    comment: /--[^\n]*/,
  },
  css: { keywords: new Set(["important", "from", "to", "and", "not", "var"]), comment: /\/\*[^\n]*/ },
  json: { keywords: new Set(["true", "false", "null"]), comment: null },
  bash: {
    keywords: new Set([
      "echo", "cd", "ls", "export", "if", "then", "fi", "for", "in", "do", "done",
      "function", "return", "local", "while", "case", "esac", "source", "sudo",
    ]),
    comment: /#[^\n]*/,
  },
};

export function languageKey(language: string): string {
  const value = language.trim().toLowerCase();
  if (["tsx", "ts", "typescript"].includes(value)) return "ts";
  if (["jsx", "js", "javascript"].includes(value)) return "js";
  if (["py", "python"].includes(value)) return "python";
  if (["rs", "rust"].includes(value)) return "rust";
  if (["go", "golang"].includes(value)) return "go";
  if (["css", "scss", "less"].includes(value)) return "css";
  if (["sql"].includes(value)) return "sql";
  if (["sh", "bash", "shell", "zsh"].includes(value)) return "bash";
  return "js";
}

const stringRegex = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/;
const numberRegex = /\b\d+(?:\.\d+)?\b/;
const wordRegex = /[A-Za-z_$][\w$]*/;

export interface Token {
  text: string;
  color: string;
}

export function tokenizeLine(line: string, theme: CodeTheme, language: string): Token[] {
  if (!line) return [];
  const spec = LANGUAGES[languageKey(language)] ?? LANGUAGES.js;
  const tokens: Token[] = [];
  let index = 0;
  while (index < line.length) {
    const rest = line.slice(index);
    if (spec.comment && spec.comment.test(rest) && rest.match(spec.comment)?.index === 0) {
      tokens.push({ text: rest, color: theme.comment });
      break;
    }
    const char = line[index];
    if (char === " " || char === "\t") {
      let end = index;
      while (end < line.length && (line[end] === " " || line[end] === "\t")) end += 1;
      tokens.push({ text: line.slice(index, end), color: theme.text });
      index = end;
      continue;
    }
    const stringMatch = rest.match(stringRegex);
    if (stringMatch && stringMatch.index === 0) {
      tokens.push({ text: stringMatch[0], color: theme.string });
      index += stringMatch[0].length;
      continue;
    }
    const wordMatch = rest.match(wordRegex);
    if (wordMatch && wordMatch.index === 0) {
      const word = wordMatch[0];
      const lower = word.toLowerCase();
      const isKeyword = spec.keywords.has(word) || spec.keywords.has(lower);
      tokens.push({ text: word, color: isKeyword ? theme.keyword : theme.text });
      index += word.length;
      continue;
    }
    const numberMatch = rest.match(numberRegex);
    if (numberMatch && numberMatch.index === 0) {
      tokens.push({ text: numberMatch[0], color: theme.number });
      index += numberMatch[0].length;
      continue;
    }
    tokens.push({ text: char, color: theme.punctuation });
    index += 1;
  }
  return tokens;
}

export interface CodeLayout {
  padding: number;
  header: number;
  lineHeight: number;
  codeTop: number;
  height: number;
  lines: string[];
  gutter: number;
  marker: number;
  digits: number;
  charWidth: number;
}

export function codeLayout(
  node: Pick<CodeNode, "code" | "fontSize" | "showLineNumbers" | "diff" | "fontFamily">,
): CodeLayout {
  const charWidth = monoCharWidth(node.fontSize, node.fontFamily);
  const padding = Math.round(node.fontSize * 1.5);
  const header = Math.round(node.fontSize * 2.6);
  const lineHeight = Math.round(node.fontSize * 1.6);
  const lines = node.code.replace(/\t/g, "  ").split("\n");
  const codeTop = header + Math.round(padding * 0.35);
  const digits = String(Math.max(1, lines.length)).length;
  const gutter = node.showLineNumbers
    ? Math.round(digits * charWidth + node.fontSize * 0.9)
    : 0;
  const marker = node.diff ? Math.round(charWidth * 1.5) : 0;
  return {
    padding,
    header,
    lineHeight,
    codeTop,
    lines,
    gutter,
    marker,
    digits,
    charWidth,
    height: codeTop + lines.length * lineHeight + padding,
  };
}

let charMeasureCtx: CanvasRenderingContext2D | null = null;
const charWidths = new Map<string, number>();

export function monoCharWidth(fontSize: number, family: string = CODE_FONT): number {
  const key = `${family}@${fontSize}`;
  const cached = charWidths.get(key);
  if (cached) return cached;
  if (!charMeasureCtx && typeof document !== "undefined") {
    charMeasureCtx = document.createElement("canvas").getContext("2d");
  }
  let width = fontSize * 0.6;
  if (charMeasureCtx) {
    charMeasureCtx.font = `${fontSize}px ${family}`;
    width = charMeasureCtx.measureText("M").width;
  }
  charWidths.set(key, width);
  return width;
}
