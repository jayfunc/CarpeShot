import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import test from "node:test";
import ts from "typescript";

const src = new URL("../src/", import.meta.url);
const renderStubs = new Map([
  ["react", "export const useMemo = (factory) => factory();"],
  ["react-konva", 'export const Rect = "Rect", Image = "Image";'],
  ["@/lib/useImage", "export const useImage = (src) => src ? { width: 640, height: 480 } : undefined;"],
  ["@/lib/mesh", "export const meshDataUrl = (preset) => preset;"],
]);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.endsWith("ArtboardBackground.tsx") ||
        context.parentURL?.endsWith("BackdropTop.tsx")) {
      const stub = renderStubs.get(specifier);
      if (stub) return { url: `data:text/javascript,${encodeURIComponent(stub)}`, shortCircuit: true };
    }
    let url;
    if (specifier.startsWith("@/")) url = new URL(specifier.slice(2), src);
    else if (specifier.startsWith(".") && context.parentURL?.startsWith(src.href)) {
      url = new URL(specifier, context.parentURL);
    }
    if (url && !extname(url.pathname)) url.pathname += ".ts";
    return nextResolve(url?.href ?? specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith(src.href) && url.endsWith(".tsx")) {
      const source = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
        compilerOptions: { module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
      }).outputText;
      return { format: "module", source, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
let backdropParallaxOffset, shadowOverlayCanvas, shadowOverlayDataUrl, SHADOW_OVERLAYS;
let patternCanvas, ArtboardBackground, BackdropTop, applyElementTiming;
try {
  ({ backdropParallaxOffset, shadowOverlayCanvas, shadowOverlayDataUrl, SHADOW_OVERLAYS } =
    await import("../src/lib/backdrop.ts"));
  ({ patternCanvas } = await import("../src/lib/patterns.ts"));
  ({ applyElementTiming } = await import("../src/lib/scene/timing.ts"));
  ({ ArtboardBackground } = await import("../src/components/editor/ArtboardBackground.tsx"));
  ({ BackdropTop } = await import("../src/components/editor/BackdropTop.tsx"));
} finally {
  hooks.deregister();
}

const board = { width: 1000, height: 600, radius: 24, noise: 0, background: { type: "solid", color: "#123456" } };
const shot = (patch = {}) => ({ x: 700, y: 350, width: 200, height: 100, visible: true, ...patch });
const scene = (patch = {}) => ({ artboard: board, backdrop: { parallax: true }, shots: [shot()], annotations: [], ...patch });
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`);
const children = (element) => element.props.children.flat().filter(Boolean);

function withCanvas(run) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
  const canvases = [];
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, "canvas");
      const colors = [];
      const context = {
        beginPath() {}, arc() {}, ellipse() {}, moveTo() {}, lineTo() {},
        save() {}, restore() {}, translate() {}, rotate() {},
        fill() { colors.push(this.fillStyle); },
        stroke() { colors.push(this.strokeStyle); },
        fillRect() { colors.push(this.fillStyle); },
        createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
        putImageData() {},
      };
      const canvas = {
        colors, encodes: 0,
        getContext() { return context; },
        toDataURL() { this.encodes++; return `data:image/png;base64,${canvases.indexOf(this)}`; },
      };
      canvases.push(canvas);
      return canvas;
    },
  };
  try { run(canvases); }
  finally {
    if (previous) Object.defineProperty(globalThis, "document", previous);
    else delete globalThis.document;
  }
}

function freeze(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

test("disabled, empty, hidden and transparent foregrounds do not move the backdrop", () => {
  for (const input of [
    scene({ backdrop: undefined }), scene({ backdrop: { parallax: false } }),
    scene({ shots: [] }), scene({ shots: [shot({ visible: false })] }),
    scene({ shots: [shot({ opacity: 0 })] }),
    scene({ shots: [], annotations: [{ type: "rect", visible: false }, { type: "text", opacity: 0 }] }),
  ]) assert.deepEqual(backdropParallaxOffset(input), { x: 0, y: 0 });
});

test("centers and tilt produce opposite motion bounded to four percent per axis", () => {
  const centered = shot({ x: 400, y: 250 });
  assert.deepEqual(backdropParallaxOffset(scene({ shots: [centered] })), { x: 0, y: 0 });
  const offset = backdropParallaxOffset(scene());
  close(offset.x, -18);
  close(offset.y, -6);
  for (const direction of [-1, 1]) {
    const result = backdropParallaxOffset(scene({ shots: [shot({
      x: direction * 10000, y: direction * 10000,
      tilt: { rx: direction * 360, ry: direction * 360 },
    })] }));
    close(result.x, -direction * board.width * 0.04);
    close(result.y, -direction * board.height * 0.04);
    const tiltOnly = backdropParallaxOffset(scene({ shots: [{ ...centered, tilt: { rx: 45 * direction, ry: 45 * direction } }] }));
    close(tiltOnly.x, -10 * direction);
    close(tiltOnly.y, -6 * direction);
  }
});

test("annotation bounds include point offsets and text height in the foreground center", () => {
  const annotation = { type: "draw", x: 600, y: 250, points: [100, 100, 300, 200] };
  assert.deepEqual(backdropParallaxOffset(scene({ shots: [], annotations: [annotation] })), backdropParallaxOffset(scene()));
  const text = { type: "text", x: 400, y: 274, width: 200, fontSize: 20, text: "line\nline" };
  assert.deepEqual(backdropParallaxOffset(scene({ shots: [], annotations: [text] })), { x: 0, y: 0 });
});

test("opacity fades influence smoothly and hidden layers cannot skew the average", () => {
  const full = backdropParallaxOffset(scene());
  const half = backdropParallaxOffset(scene({ shots: [shot({ opacity: 0.5 })] }));
  close(half.x, full.x / 2);
  close(half.y, full.y / 2);
  const mirrored = shot({ x: 100, y: 150 });
  assert.deepEqual(backdropParallaxOffset(scene({ shots: [shot(), mirrored, shot({ x: 99999, visible: false })] })), { x: 0, y: 0 });
});

test("the same immutable timed scene always produces the same preview/export offset", () => {
  const input = scene({ shots: [shot({ timing: { in: 1, out: 3, enter: "left", enterDuration: 0.5 } })] });
  const saved = structuredClone(input);
  for (const time of [0, 1, 1.1, 1.5, 2.5, 3]) {
    const preview = freeze(applyElementTiming(structuredClone(input), time));
    const exported = freeze(applyElementTiming(structuredClone(input), time));
    assert.deepEqual(backdropParallaxOffset(preview), backdropParallaxOffset(exported));
    if (time <= 1 || time >= 3) assert.deepEqual(backdropParallaxOffset(preview), { x: 0, y: 0 });
    else assert.ok(backdropParallaxOffset(preview).x < 0);
  }
  assert.deepEqual(input, saved);
});

test("pattern tiles are synchronous, immutable and retain only the latest color per pattern", () => withCanvas((canvases) => {
  assert.equal(patternCanvas("none", "#112233"), undefined);
  for (const id of ["dots", "grid", "lines", "cross"]) {
    const first = patternCanvas(id, "#112233");
    assert.strictEqual(patternCanvas(id, "#112233"), first);
    const next = patternCanvas(id, "#445566");
    assert.notStrictEqual(next, first);
    assert.deepEqual(first.colors, ["#112233"]);
    assert.deepEqual(next.colors, ["#445566"]);
    assert.notStrictEqual(patternCanvas(id, "#112233"), first);
  }
  assert.equal(canvases.length, 12);
  assert.ok(canvases.every((canvas) => canvas.width === 64 && canvas.height === 64 && canvas.encodes === 0));
}));

test("shadow textures and thumbnails share one generated canvas per supported preset", () => withCanvas((canvases) => {
  for (const id of ["none", "", "unsupported"]) {
    assert.equal(shadowOverlayCanvas(id), undefined);
    assert.equal(shadowOverlayDataUrl(id), "");
  }
  for (const { id } of SHADOW_OVERLAYS.filter(({ id }) => id !== "none")) {
    const canvas = shadowOverlayCanvas(id);
    assert.equal(canvas.width, 640);
    assert.equal(canvas.encodes, 0);
    assert.strictEqual(shadowOverlayCanvas(id), canvas);
    const thumbnail = shadowOverlayDataUrl(id);
    assert.equal(shadowOverlayDataUrl(id), thumbnail);
    assert.equal(canvas.encodes, 1);
    assert.strictEqual(shadowOverlayCanvas(id), canvas);
  }
  assert.equal(canvases.length, SHADOW_OVERLAYS.length - 1);
}));

test("rendered patterns update immediately while overlays use separate depth offsets", () => withCanvas(() => {
  const backdrop = {
    parallax: true, pattern: "dots", patternColor: "#abcdef", patternScale: 32, patternOpacity: 0.4,
    overlayColor: "#fedcba", overlayOpacity: 0.3, shadowOverlayId: "blinds",
    shadowOverlayMode: "underlay", shadowOverlayOpacity: 0.25, vignette: 0.4,
  };
  const offset = { x: -30, y: 18 };
  const props = { artboard: { ...board, noise: 0.1 }, backdrop, offset };
  const first = children(ArtboardBackground(props));
  const pattern = first.find(({ props }) => props.fillPatternImage === patternCanvas("dots", "#abcdef"));
  assert.equal(pattern.props.fillPatternX, -30);
  assert.equal(pattern.props.fillPatternY, 18);
  const second = children(ArtboardBackground({ ...props, backdrop: { ...backdrop, patternColor: "#aabbcc" } }));
  assert.ok(second.some(({ props }) => props.fillPatternImage === patternCanvas("dots", "#aabbcc")));
  const underlay = first.find(({ props }) => props.fillPatternImage === shadowOverlayCanvas("blinds"));
  assert.equal(underlay.props.fillPatternX, -15);
  assert.equal(underlay.props.fillPatternY, 9);
  const top = children(BackdropTop({ ...props, backdrop: { ...backdrop, shadowOverlayMode: "overlay" } }));
  assert.strictEqual(top[0].props.fillPatternImage, underlay.props.fillPatternImage);
  assert.equal(top[0].props.fillPatternX, -7.5);
  assert.equal(top[0].props.fillPatternY, 4.5);
  assert.equal(children(BackdropTop(props)).length, 1);
  for (const layer of [first.find(({ props }) => props.name === "noise-overlay"), first.find(({ props }) => props.fill === "#fedcba"), top[1]]) {
    assert.equal(layer.props.x, undefined);
    assert.equal(layer.props.y, undefined);
    assert.equal(layer.props.fillPatternX, undefined);
    assert.equal(layer.props.width, board.width);
    assert.equal(layer.props.height, board.height);
  }
}));

test("image and mesh overscan covers every edge at maximum motion without moving hit geometry", () => {
  for (const [width, height] of [[1000, 600], [600, 1000], [600, 600]]) {
    for (const type of ["image", "mesh"]) {
      for (const dx of [-0.04, 0, 0.04]) for (const dy of [-0.04, 0, 0.04]) {
        const artboard = { ...board, width, height, background: { type, src: "image", preset: "mesh" } };
        const layers = children(ArtboardBackground({ artboard, backdrop: { parallax: true }, offset: { x: dx * width, y: dy * height } }));
        const image = layers.find(({ type }) => type === "Image").props;
        assert.ok(image.x <= 0 && image.y <= 0);
        assert.ok(image.x + image.width >= width && image.y + image.height >= height);
        assert.equal(image.listening, false);
        assert.equal(layers[0].props.x, undefined);
        assert.equal(layers[0].props.y, undefined);
      }
    }
  }
});

test("gradient endpoints shift together while its artboard rectangle stays fixed", () => {
  const artboard = { ...board, background: { type: "gradient", from: "#000000", to: "#ffffff", angle: 37 } };
  const base = children(ArtboardBackground({ artboard }))[0].props;
  const moved = children(ArtboardBackground({ artboard, offset: { x: 20, y: -12 } }))[0].props;
  for (const key of ["fillLinearGradientStartPoint", "fillLinearGradientEndPoint"]) {
    close(moved[key].x - base[key].x, 20);
    close(moved[key].y - base[key].y, -12);
  }
  assert.equal(moved.x, undefined);
  assert.equal(moved.y, undefined);
  assert.equal(moved.width, artboard.width);
  assert.equal(moved.height, artboard.height);
});
