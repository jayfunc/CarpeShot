# Contributing

Thanks for helping out. A few ground rules:

- Open an issue before large changes so the approach can be discussed.
- Keep the render path single-source: preview and export both go through the Konva stage (see `src/components/editor/CanvasStage.tsx`). Avoid DOM-based preview tricks that would not export identically.
- Every new template, background or frame must be generated in code or be clearly licensed for redistribution. Do not import assets from other screenshot tools.
- Prefer shadcn/ui primitives. Before writing a custom widget, check `src/components/ui` and add the missing primitive with `npx shadcn@latest add <name>` instead of hand-rolling it (toast, progress, textarea and tooltips once were custom). Only build a component by hand when no shadcn/Radix equivalent exists — canvas editing controls, color swatches and texture thumbnails are the expected exceptions. When the CLI rewrites `src/lib/utils.ts`, restore the project helpers.
- Run `npm run lint` and `npm run build` before opening a pull request.
- Optional tooling lives in `tools/`; keep scripts there instead of adding packaged tooling.
- UI copy is English for now; keep it idiomatic and concise.
