export interface FontOption {
  id: string;
  label: string;
  stack: string;
}

export const TEXT_FONTS: FontOption[] = [
  { id: "inter", label: "Inter", stack: 'Inter, "Segoe UI", system-ui, sans-serif' },
  { id: "segoe", label: "Segoe", stack: '"Segoe UI", system-ui, sans-serif' },
  { id: "georgia", label: "Georgia", stack: 'Georgia, "Times New Roman", serif' },
  { id: "arial", label: "Arial", stack: "Arial, Helvetica, sans-serif" },
];

export const CODE_FONTS: FontOption[] = [
  {
    id: "jetbrains",
    label: "JetBrains Mono",
    stack: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  },
  {
    id: "consolas",
    label: "Consolas",
    stack: 'Consolas, "Courier New", monospace',
  },
  {
    id: "courier",
    label: "Courier",
    stack: '"Courier New", Courier, monospace',
  },
  {
    id: "system",
    label: "System",
    stack: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
  },
];

export function fontStack(options: FontOption[], id: string): string {
  return options.find((option) => option.id === id)?.stack ?? options[0].stack;
}

export function fontIdOf(options: FontOption[], stack: string | undefined, fallback: string): string {
  if (!stack) return fallback;
  const match = options.find((option) => option.stack === stack);
  if (match) return match.id;
  const lowered = stack.toLowerCase();
  if (lowered.includes("georgia")) return "georgia";
  if (lowered.includes("consolas")) return "consolas";
  if (lowered.includes("courier")) return "courier";
  if (lowered.includes("jetbrains")) return "jetbrains";
  if (lowered.includes("segoe")) return "segoe";
  if (lowered.includes("arial")) return "arial";
  return fallback;
}
