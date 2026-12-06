<p align="center">
  <img src="src/app/icon.svg" width="96" height="96" alt="CarpeShot logo">
</p>

# CarpeShot

**English** | [**简体中文**](README.zh-CN.md)

**Screenshot beautifier — free, open source, no watermark, no account.**

Drop in a screenshot, add a gradient background, a browser or device frame, annotations and blur redaction, then export PNG up to 6K or a looping MP4. Everything renders locally in the browser; projects are stored in IndexedDB.

Inspired by [PostSpark](https://postspark.app/), implemented independently. All backgrounds, frames and templates are generated in code — no third-party assets are bundled.

![CarpeShot editor](docs/editor-en.png)

## Features

- **Canvas** — import via drag & drop, clipboard paste, file picker or URL capture; multiple screenshots per canvas
- **Beautify** — gradient, solid, mesh and uploaded image backgrounds, grain, padding, corner radius, layered soft shadows, transparent export; auto palette merged from all visible foreground screenshots (click a swatch for solid, Apply for a harmonious gradient)
- **Frames** — browser frames, plus **43 device mockups** (iPhone, Android, iPad, MacBook, Dell, iMac, displays, Apple Watch, Apple TV) with color and portrait/landscape options; screen recordings play inside the device screen
- **Layouts** — one/two/three-device compositions and a responsive laptop + phone layout
- **Transform** — true 3D perspective tilt (homography) and Z rotation on screenshots and text/sticker annotations; middle-button drag or the panel tilt pad for screenshots, middle-button drag for text and stickers; annotations also rotate
- **Annotate** — text, rectangles, ellipses, arrows, freehand drawing, emoji stickers, editable code snippet cards with line numbers, diff highlighting and four themes
- **Social** — turn X / Bluesky post URLs into shareable cards (Bluesky imports avatars, images, quotes and replies)
- **Redact** — blur / pixelate regions that sample the screenshot underneath (good for emails, tokens, IDs)
- **Templates** — screenshot, social (X / Bluesky / story / square), code, device showcase and 3D tilt
- **Backdrop** — vignette, blur/saturation/opacity effects, dot/grid/line/cross patterns, texture shadow overlays (stripes, blinds, leaves…) with overlay/underlay, multiply tint, parallax during motion
- **Cards** — border presets (sharp/smooth/round), shadow presets (none/spread/hug) with intensity and a 9-direction light source
- **Typography** — per-text fonts (Inter, Segoe, Georgia, Arial) and per-code fonts (JetBrains Mono, Consolas, Courier, system)
- **Timeline** — snapshot keyframes: move the playhead and change anything in the properties panel (position, scale, rotation, corner radius, 3D tilt, shadows, opacity, annotation sizes, backdrop effects) and it is keyframed automatically; keyframes can be copied and pasted onto any time; five easing curves (linear/in/out/smooth/back) applied per segment or per property; MP4/WebM export follows the keyframes
- **Export** — PNG / JPG / WebP at canvas size, 2x, 4K, 6K; copy to clipboard; MP4 or WebM animation (2K, up to 60fps) with six motion presets
- **Projects** — autosave to IndexedDB, project list, `.carpeshot` scene files (JSON, versioned)
- **URL capture** (optional) — headless Playwright worker with SSRF guards
- **PWA** — installable with offline shell caching
- **Themes** — warm paper (light) and dark studio palettes with a top-bar toggle, persisted per browser; the UI accent color is derived from the foreground palette and tuned per theme
- **Bilingual UI** — English and Simplified Chinese with a top-bar toggle, persisted per browser
- **Extensions** — Chrome and Firefox capture extensions, plus a VS Code command that sends code selections to the editor

## Quick start

```bash
npm install
npm run dev
```

Open http://localhost:3000.

### Optional: URL → screenshot

```bash
npm run capture:setup   # installs Playwright + Chromium (dev dependency)
```

Restart the dev server afterwards. The `/api/capture` route refuses private/local addresses and blocks redirects into private networks.

### Optional: Chrome / Firefox extension

See [`extension/README.md`](extension/README.md) and [`extension-firefox/README.md`](extension-firefox/README.md). Set `EDITOR_URL` in `background.js` and the matching host permission in `manifest.json` to your deployed editor.

### Optional: VS Code extension

See [`vscode-extension/README.md`](vscode-extension/README.md). It sends the current selection to the editor as a code card via `?code=` links.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `V` `T` `R` `O` `A` `P` `B` `X` | Select / Text / Rect / Ellipse / Arrow / Draw / Blur / Pixelate |
| `Ctrl/Cmd + Z` / `Shift + Z` | Undo / redo |
| `Ctrl/Cmd + D` | Duplicate selection |
| `Delete` / `Backspace` | Delete selection |
| `Esc` | Deselect, back to Select tool |
| Wheel / middle-drag | Zoom / pan |
| Double-click text or code | Inline edit |

## Architecture

```
src/lib/scene/        Scene model, presets, operations, templates, layouts
src/lib/store.ts      Zustand store with gesture-coalesced undo/redo
src/lib/devices.ts    43 device specs (screen ratios, colors, notches)
src/lib/mesh.ts       Procedural mesh-gradient backgrounds (CC0, code-generated)
src/lib/social.ts     Social card layout + text measurement
src/lib/perspective.ts 3D perspective tilt (homography via strip resampling)
src/lib/timeline.ts   Keyframe sampling + scene transform / parallax
src/lib/patterns.ts   Backdrop pattern tiles
src/lib/code.ts       Code tokenizer, themes, languages, diff layout
src/components/editor Konva canvas, panels, dialogs, device frames, social cards
src/components/ui     shadcn/ui primitives (Radix + Tailwind)
src/lib/storage.ts    IndexedDB persistence
src/app/api/capture   Optional Playwright capture endpoint
src/app/api/social    X oEmbed / Bluesky public API import
tools/capture-worker  Headless capture worker (spawned by the API route)
extension/            Chrome MV3 capture extension
extension-firefox/    Firefox MV3 capture extension
vscode-extension/     VS Code command (selection → code card)
```

Rendering uses a single Konva `Stage`: the workspace view is a transformed group, and export temporarily resizes the stage to the target pixel size, so preview and export share one render path. The UI layer is built with shadcn/ui (Radix primitives, Tailwind v4 tokens).

## Deploy

The editor is fully static-friendly, but URL capture needs a Node runtime with Chromium. Deploy the app on any Next.js host; either skip URL capture or self-host with `npm run capture:setup`. MP4 export requires a Chromium-based browser (WebCodecs).

## Credits

The code in this project was written by DeepSeek.

## License

MIT — see [LICENSE](LICENSE).
