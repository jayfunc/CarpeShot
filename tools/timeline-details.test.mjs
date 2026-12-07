import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import test from "node:test";

// Resolve real source modules only in this process; Node strips their TypeScript.
const src = new URL("../src/", import.meta.url);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    let url;
    if (specifier.startsWith("@/")) url = new URL(specifier.slice(2), src);
    else if (specifier.startsWith(".") && context.parentURL?.startsWith(src.href)) {
      url = new URL(specifier, context.parentURL);
    }
    if (url && !extname(url.pathname)) url.pathname += ".ts";
    return nextResolve(url?.href ?? specifier, context);
  },
});
let getTimelineChannelSegments, sampleTimelineSnapshot, easeValue, findTrackKeyframeAt, removeTrackKeyframeAt;
let snapshotTracks, snapshotScene, upsertTimelineKeyframe, diffSnapshot, applySnapshotToScene, useEditor;
try {
  ({ getTimelineChannelSegments, sampleTimelineSnapshot, easeValue, findTrackKeyframeAt, removeTrackKeyframeAt,
    snapshotTracks, snapshotScene, upsertTimelineKeyframe, diffSnapshot, applySnapshotToScene } =
    await import("../src/lib/timeline.ts"));
  ({ useEditor } = await import("../src/lib/store.ts"));
} finally {
  hooks.deregister();
}

const base = {
  shots: {
    s: {
      x: 999, y: 999, zoom: 1, rotation: 0, radius: 0, tiltX: 0, tiltY: 0,
      shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0, shadowOpacity: 0, opacity: 1,
    },
  },
};
const frame = (t, state, out) => ({ t, state: { shots: {}, ...state }, out });
const shotFrame = (t, values, out, id = "s") => frame(t, { shots: { [id]: values } }, out);
const timeline = (keyframes, easing = "linear") => ({ duration: 8, loop: true, easing, keyframes });
const row = (key, from, to, startTime, endTime, easing = "linear", inheritedEasing = easing, override) =>
  ({ key, prop: key.split(":").at(-1), from, to, startTime, endTime, easing, inheritedEasing, override });
const details = (tl, time, snapshot = base, kind = "shot", id = "s") =>
  getTimelineChannelSegments(tl, time, snapshot, kind, id);
function assertRows(actual, expected) {
  const sorted = (rows) => rows.map((item) => ({ ...item, override: item.override }))
    .sort((a, b) => a.key.localeCompare(b.key));
  assert.deepEqual(sorted(actual), sorted(expected));
}
function assertSampling(tl, time, snapshot = base, kind = "shot", id = "s") {
  const sampled = sampleTimelineSnapshot(tl, time / tl.duration, snapshot);
  const values = kind === "backdrop" ? sampled.backdrop
    : kind === "shot" ? sampled.shots[id] : sampled.annotations[id];
  for (const segment of details(tl, time, snapshot, kind, id)) {
    const u = (time - segment.startTime) / (segment.endTime - segment.startTime);
    const expected = segment.from + (segment.to - segment.from) * easeValue(segment.easing, u);
    assert.ok(Math.abs(values[segment.prop] - expected) < 1e-10, `${segment.key} at ${time}s`);
  }
}
function freeze(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

const insertScene = freeze({
  artboard: { noise: 0.04, radius: 16, background: { type: "solid", color: "#123456" } },
  shots: ["s", "other"].map((id) => ({
    id, x: 10, y: 20, radius: 8,
    shadow: { blur: 4, offsetY: 2, opacity: 0.3 },
  })),
  annotations: ["s", "other"].map((id) => ({
    id, type: "text", x: 30, y: 40, fontSize: 24,
  })),
});
const insertTracks = [
  { kind: "shot", id: "s" },
  { kind: "annotation", id: "s" },
  { kind: "backdrop", id: null },
];

for (let mask = 0; mask < 8; mask++) {
  test(`manual snapshot only captures the selected tracks (mask ${mask})`, () => {
    const tracks = insertTracks.filter((_, index) => mask & (1 << index));
    const all = snapshotScene(insertScene);
    const expected = { shots: {} };
    if (mask & 1) expected.shots.s = all.shots.s;
    if (mask & 2) expected.annotations = { s: all.annotations.s };
    if (mask & 4) expected.backdrop = all.backdrop;
    assert.deepEqual(snapshotTracks(insertScene, tracks), expected);
  });
}

test("a missing selected track never falls back to keying the whole scene", () => {
  assert.deepEqual(snapshotTracks(insertScene, [
    { kind: "shot", id: "missing" }, { kind: "annotation", id: "missing" },
  ]), { shots: {} });
});

test("inserting selected tracks at a shared time preserves unselected tracks and easing", () => {
  const shared = frame(1, {
    shots: { s: { x: -10 }, other: { x: 50 } },
    annotations: { s: { x: -30 }, other: { x: 60 } },
    backdrop: { blur: 7 },
  }, { easing: "easeIn", channels: { "shot:other:x": "back" } });
  const frames = freeze([shotFrame(0, { x: 0 }), shared, shotFrame(2, { x: 100 })]);
  const before = structuredClone(frames);
  const patch = snapshotTracks(insertScene, insertTracks.slice(0, 2));
  const result = upsertTimelineKeyframe(frames, 1, patch);
  const expected = structuredClone(before);
  expected[1].state.shots.s = patch.shots.s;
  expected[1].state.annotations.s = patch.annotations.s;
  assert.deepEqual(result, expected);
  assert.deepEqual(frames, before);
});

for (const kind of ["shot", "annotation", "backdrop"]) {
  test(`deleting ${kind} at a shared time preserves other tracks and adjacent frames`, () => {
    const shared = frame(1, {
      shots: { s: { x: 10 }, other: { x: 20 } },
      annotations: { s: { opacity: 0 }, other: { x: 30 } },
      backdrop: { blur: 5 },
    }, { easing: "easeIn", channels: { "shot:other:x": "back" } });
    const frames = [shotFrame(0, { x: 0 }), shared, { ...structuredClone(shared), t: 1.08 }];
    const before = structuredClone(frames);
    freeze(frames);
    const id = kind === "backdrop" ? null : "s";
    assert.strictEqual(findTrackKeyframeAt(frames, 1, kind, id), shared);
    const result = removeTrackKeyframeAt(frames, 1, kind, id);
    const expected = structuredClone(before);
    if (kind === "backdrop") delete expected[1].state.backdrop;
    else delete expected[1].state[kind === "shot" ? "shots" : "annotations"].s;
    assert.deepEqual(result, expected);
    assert.strictEqual(result[0], frames[0]);
    assert.strictEqual(result[2], frames[2]);
    assert.equal(findTrackKeyframeAt(result, 1, kind, id), undefined);
    assert.strictEqual(removeTrackKeyframeAt(result, 1, kind, id), result);
    assert.deepEqual(frames, before);
  });

  test(`deleting the final ${kind} entry drops the now-empty frame`, () => {
    const state = kind === "backdrop" ? { backdrop: { blur: 1 } }
      : { [kind === "shot" ? "shots" : "annotations"]: { s: { x: 1 } } };
    const frames = freeze([frame(1, state)]);
    assert.deepEqual(removeTrackKeyframeAt(frames, 1, kind, kind === "backdrop" ? null : "s"), []);
  });
}

test("deletion is a no-op off the playhead tick or on a track without a keyframe", () => {
  const frames = freeze([shotFrame(1, { x: 10 }), shotFrame(1.08, { x: 20 })]);
  for (const [time, kind, id] of [
    [0.99, "shot", "s"], [1.01, "shot", "s"], [1.04, "shot", "s"],
    [1, "shot", "missing"], [1, "shot", null], [1, "annotation", "s"], [1, "backdrop", null],
  ]) {
    assert.equal(findTrackKeyframeAt(frames, time, kind, id), undefined);
    assert.strictEqual(removeTrackKeyframeAt(frames, time, kind, id), frames);
  }
  assert.deepEqual(removeTrackKeyframeAt([], 1, "backdrop", null), []);
});

test("deletion matches the displayed hundredths grid despite floating-point noise", () => {
  const frames = freeze([shotFrame(0.3, { x: 10 })]);
  assert.strictEqual(findTrackKeyframeAt(frames, 0.1 + 0.2, "shot", "s"), frames[0]);
  assert.deepEqual(removeTrackKeyframeAt(frames, 0.1 + 0.2, "shot", "s"), []);
});

test("sparse interleaved layers/properties keep their own intervals and starting easing", () => {
  const tl = timeline([
    shotFrame(6, { x: 60 }, { easing: "back" }),
    shotFrame(2, { y: 20 }, { easing: "easeIn" }),
    shotFrame(0, { x: -20 }, { easing: "easeOut", channels: { "shot:s:x": "linear" } }),
    shotFrame(4, { x: 800 }, { easing: "back" }, "other"),
    frame(3, { annotations: { s: { x: 100 } } }, { channels: { "shot:s:x": "back" } }),
    shotFrame(5, { y: -10 }, { easing: "smooth" }),
    frame(7, { backdrop: { blur: 9 } }),
  ]);
  const before = structuredClone({ tl, base });
  freeze(tl);
  freeze(base);
  const x = row("shot:s:x", -20, 60, 0, 6, "linear", "easeOut", "linear");
  const y = row("shot:s:y", 20, -10, 2, 5, "easeIn");
  for (const time of [0, 1, 2, 2.75, 3, 4, 5, 6, 6.01, 7]) {
    assertRows(details(tl, time), time > 6 ? [] : time < 2 || time > 5 ? [x] : [x, y]);
    assertSampling(tl, time);
  }
  assert.equal(sampleTimelineSnapshot(tl, 3 / 8, base).shots.s.x, 20);
  assert.ok(Math.abs(sampleTimelineSnapshot(tl, 4 / 8, base).shots.s.y - 100 / 9) < 1e-10);
  assert.deepEqual({ tl, base }, before);
});

const boundaries = timeline([
  shotFrame(1, { x: -10 }, { easing: "easeIn" }),
  shotFrame(2, { y: 99 }),
  shotFrame(3, { x: 0 }, { easing: "easeOut" }),
  shotFrame(5, { x: 10 }, { easing: "back" }),
  shotFrame(7, { x: 123 }, undefined, "other"),
]);
for (const [time, expected] of [
  [-1, []], [0, []], [0.999, []],
  [1, [row("shot:s:x", -10, 0, 1, 3, "easeIn")]],
  [2.999, [row("shot:s:x", -10, 0, 1, 3, "easeIn")]],
  [3, [row("shot:s:x", 0, 10, 3, 5, "easeOut")]],
  [5, [row("shot:s:x", 0, 10, 3, 5, "easeOut")]],
  [5.001, []], [8, []],
]) {
  test(`channel boundaries at ${time}s use [start,end), with final-key exception`, () => {
    assertRows(details(boundaries, time), expected);
    if (time >= 0) assertSampling(boundaries, time);
  });
}

test("missing timelines, empty/single channels, absent objects and holds have no fake changes", () => {
  for (const tl of [undefined, timeline([]), timeline([shotFrame(2, { x: 0 })])]) {
    for (const time of [0, 2, 4, 8]) assertRows(details(tl, time), []);
  }
  const single = sampleTimelineSnapshot(timeline([shotFrame(2, { x: 0 })]), 0.5, base);
  assert.equal(single.shots.s.x, 0);
  assert.equal(single.shots.s.zoom, 1);
  assert.strictEqual(sampleTimelineSnapshot(undefined, 0.5, base), base);
  for (const value of [-5, 0, 2]) {
    const tl = timeline([shotFrame(0, { x: value }), shotFrame(4, { x: value })]);
    for (const time of [0, 1, 4]) assertRows(details(tl, time), []);
  }
  const tl = timeline([
    shotFrame(0, { x: 0 }), shotFrame(2, { x: 10 }), shotFrame(4, { x: 10 }),
    shotFrame(6, { x: 0 }), shotFrame(8, { x: 0 }),
  ]);
  for (const time of [2, 3, 6, 7, 8]) assertRows(details(tl, time), []);
  assertRows(details(tl, 4), [row("shot:s:x", 10, 0, 4, 6)]);
  assertRows(details(tl, 1, base, "shot", "missing"), []);
  assertRows(details(tl, 1, { shots: {} }, "annotation", "missing"), []);
  assertRows(details(tl, 1, { shots: {} }, "backdrop", null), []);
});

test("only numeric property samples count; zero and negative values are retained", () => {
  const tl = timeline([
    shotFrame(0, { x: -4 }), shotFrame(1, { x: null }),
    shotFrame(2, { x: "12" }), shotFrame(3, { x: undefined }), shotFrame(4, { x: 0 }),
  ]);
  assertRows(details(tl, 2), [row("shot:s:x", -4, 0, 0, 4)]);
  assert.equal(sampleTimelineSnapshot(tl, 2 / 8, base).shots.s.x, -2);
  assertSampling(tl, 2);
});

for (const [name, out, fallback, easing, inherited, override, quarter] of [
  ["channel over frame and timeline", { easing: "easeIn", channels: { "shot:s:x": "back" } },
    "easeOut", "back", "easeIn", "back", 0.775],
  ["frame over timeline and unrelated override", { easing: "easeIn", channels: { "shot:other:x": "back" } },
    "linear", "easeIn", "easeIn", undefined, 0.015625],
  ["timeline with unrelated property override", { channels: { "shot:s:y": "back" } },
    "easeOut", "easeOut", "easeOut", undefined, 0.578125],
  ["default smooth", undefined, undefined, "smooth", "smooth", undefined, 0.15625],
  ["channel with inherited timeline", { channels: { "shot:s:x": "linear" } },
    "easeOut", "linear", "easeOut", "linear", 0.25],
  ["channel with inherited default", { channels: { "shot:s:x": "easeIn" } },
    undefined, "easeIn", "smooth", "easeIn", 0.015625],
  ["empty out defaults to smooth", {}, undefined, "smooth", "smooth", undefined, 0.15625],
]) {
  test(`easing priority: ${name}`, () => {
    const tl = { ...timeline([
      shotFrame(0, { x: -8 }, out),
      shotFrame(0.5, { y: 4 }, { easing: "back", channels: { "shot:s:x": "easeOut" } }),
      shotFrame(4, { x: 8 }, { easing: "back", channels: { "shot:s:x": "back" } }),
    ]), easing: fallback };
    assertRows(details(tl, 1), [row("shot:s:x", -8, 8, 0, 4, easing, inherited, override)]);
    assert.ok(Math.abs(sampleTimelineSnapshot(tl, 1 / 8, base).shots.s.x - (-8 + 16 * quarter)) < 1e-10);
    assertSampling(tl, 1);
  });
}

test("annotation optional channels must exist in base, including zero-valued ones", () => {
  const optional = ["width", "height", "strokeWidth", "strength", "tiltX", "tiltY"];
  const snapshot = { shots: {}, annotations: { a: { x: 0, y: 0, rotation: 0, fontSize: 16, opacity: 0 } } };
  const tl = timeline([
    frame(0, { annotations: { a: { fontSize: 12, opacity: 0, ...Object.fromEntries(optional.map((p) => [p, 0])) } } },
      { easing: "easeOut", channels: { "annotation:a:fontSize": "linear" } }),
    shotFrame(1, { fontSize: 90 }, { easing: "back" }, "a"),
    frame(2, { annotations: { other: { fontSize: 50 } } }, { easing: "back" }),
    frame(4, { annotations: { a: { fontSize: 24, opacity: 1, ...Object.fromEntries(optional.map((p) => [p, 10])) } } }),
  ]);
  const expected = [
    row("annotation:a:fontSize", 12, 24, 0, 4, "linear", "easeOut", "linear"),
    row("annotation:a:opacity", 0, 1, 0, 4, "easeOut"),
  ];
  assertRows(details(tl, 2, snapshot, "annotation", "a"), expected);
  assertSampling(tl, 2, snapshot, "annotation", "a");
  assertRows(details(tl, 2, snapshot, "annotation", "other"), []);
  for (const prop of optional) {
    const withProp = structuredClone(snapshot);
    withProp.annotations.a[prop] = 0;
    assertRows(details(tl, 2, withProp, "annotation", "a"),
      [...expected, row(`annotation:a:${prop}`, 0, 10, 0, 4, "easeOut")]);
    assertSampling(tl, 2, withProp, "annotation", "a");
  }
});

test("backdrop and all RGB channels use null-id keys and independent sparse intervals", () => {
  const colors = { bgFromR: 255, bgFromG: 128, bgFromB: 64, bgToR: 32, bgToG: 16, bgToB: 8 };
  const zeros = Object.fromEntries(Object.keys(colors).map((prop) => [prop, 0]));
  const backdrop = {
    vignette: 0, blur: 0, saturation: 1, opacity: 1, patternOpacity: 0,
    patternScale: 16, overlayOpacity: 0, noise: 0, artboardRadius: 0,
  };
  const snapshot = { shots: {}, backdrop: { ...backdrop, ...zeros } };
  const tl = timeline([
    frame(0, { backdrop: { noise: 0, blur: 0, ...zeros } },
      { easing: "easeIn", channels: { "backdrop:bgFromR": "linear" } }),
    shotFrame(1, { x: 200 }, { easing: "back" }),
    frame(2, { backdrop: { blur: 4 } }, { easing: "back" }),
    frame(4, { backdrop: { noise: 1, ...colors } }, { easing: "easeOut" }),
    shotFrame(8, { x: 400 }),
  ]);
  const expected = [
    row("backdrop:noise", 0, 1, 0, 4, "easeIn"),
    row("backdrop:blur", 0, 4, 0, 2, "easeIn"),
    ...Object.entries(colors).map(([prop, to]) => row(`backdrop:${prop}`, 0, to, 0, 4,
      prop === "bgFromR" ? "linear" : "easeIn", "easeIn", prop === "bgFromR" ? "linear" : undefined)),
  ];
  for (const time of [0, 1, 2, 3, 4]) {
    assertRows(details(tl, time, snapshot, "backdrop", null),
      expected.filter((segment) => time <= segment.endTime));
    assertSampling(tl, time, snapshot, "backdrop", null);
  }
  assertRows(details(tl, 4.001, snapshot, "backdrop", null), []);
  assertRows(details(tl, 1, { shots: {}, backdrop }, "backdrop", null), expected.slice(0, 2));
  assertRows(details(tl, 1, { shots: {} }, "backdrop", null), []);
});

const backdropScene = (backdrop = {}) => ({
  version: 1,
  artboard: { width: 1000, height: 800, noise: 0, radius: 12, background: { type: "solid", color: "#123456" } },
  shots: [], annotations: [],
  backdrop: {
    vignette: 0, blur: 0, saturation: 1, opacity: 1, patternOpacity: 0.12, patternScale: 16,
    pattern: "none", patternColor: "#ffffff", overlayColor: "#000000", overlayOpacity: 0,
    shadowOverlayId: "none", shadowOverlayOpacity: 0.3, shadowOverlayMode: "overlay", parallax: false,
    ...backdrop,
  },
});

test("backdrop snapshots round-trip colors, texture choices and switches without leaking RGB channels", () => {
  const scene = freeze(backdropScene({ pattern: "dots", patternColor: "#123456", overlayColor: "#abcdef",
    shadowOverlayId: "leaves", shadowOverlayOpacity: 0.65, shadowOverlayMode: "underlay", parallax: true }));
  const snapshot = snapshotTracks(scene, [{ kind: "backdrop", id: null }]);
  assert.deepEqual([snapshot.backdrop.patternR, snapshot.backdrop.patternG, snapshot.backdrop.patternB], [18, 52, 86]);
  assert.deepEqual([snapshot.backdrop.overlayR, snapshot.backdrop.overlayG, snapshot.backdrop.overlayB], [171, 205, 239]);
  assert.deepEqual(applySnapshotToScene(backdropScene(), snapshot), scene);
});

for (const [prop, from, to] of [
  ["pattern", "none", "cross"], ["shadowOverlayId", "none", "bokeh"],
  ["shadowOverlayMode", "overlay", "underlay"], ["parallax", false, true],
]) {
  test(`${prop} auto-key captures both directions and holds until exact key time`, () => {
    const a = snapshotScene(backdropScene({ [prop]: from }));
    const b = snapshotScene(backdropScene({ [prop]: to }));
    const patch = diffSnapshot(a, b);
    assert.deepEqual(patch, { shots: {}, annotations: {}, backdrop: { [prop]: to } });
    assert.deepEqual(diffSnapshot(b, a).backdrop, { [prop]: from });
    const tl = timeline([frame(0, a, { easing: "back" }), frame(2, { backdrop: { blur: 7 } }),
      frame(4, patch), frame(6, { backdrop: { [prop]: from } })], "back");
    for (const [time, expected] of [[0, from], [3.999, from], [4, to], [5, to], [5.999, to], [6, from], [8, from]]) {
      assert.equal(sampleTimelineSnapshot(tl, time / 8, b).backdrop[prop], expected);
    }
    assert.ok(details(tl, 2, b, "backdrop", null).every((segment) => segment.prop !== prop));
  });

  test(`legacy first backdrop key uses the old ${prop} default only when that channel is animated`, () => {
    const legacy = snapshotScene(backdropScene());
    for (const key of ["pattern", "shadowOverlayId", "shadowOverlayMode", "parallax"]) delete legacy.backdrop[key];
    const live = snapshotScene(backdropScene({ [prop]: to }));
    const tl = timeline([frame(0, legacy), frame(4, { backdrop: { [prop]: to } }),
      frame(5, { backdrop: { blur: 3 } })]);
    assert.equal(sampleTimelineSnapshot(tl, 0, live).backdrop[prop], from);
    assert.equal(sampleTimelineSnapshot(tl, 3 / 8, live).backdrop[prop], from);
    assert.equal(sampleTimelineSnapshot(tl, 4 / 8, live).backdrop[prop], to);
    assert.equal(sampleTimelineSnapshot(tl, 7 / 8, live).backdrop[prop], to);
    assert.equal(sampleTimelineSnapshot(timeline([frame(0, legacy)]), 0, live).backdrop[prop], to);
  });
}

test("pattern and tint RGB plus texture opacity interpolate with per-channel easing", () => {
  const a = snapshotScene(backdropScene({ patternColor: "#000000", overlayColor: "#ff0000", shadowOverlayOpacity: 0 }));
  const b = snapshotScene(backdropScene({ patternColor: "#ffffff", overlayColor: "#0000ff", shadowOverlayOpacity: 1 }));
  const tl = timeline([frame(0, a, { easing: "smooth", channels: { "backdrop:patternR": "easeIn" } }),
    frame(1, { backdrop: { pattern: "dots" } }), frame(4, diffSnapshot(a, b))]);
  const sampled = sampleTimelineSnapshot(tl, 2 / 8, b);
  assert.equal(sampled.backdrop.patternR, 31.875);
  assert.equal(sampled.backdrop.patternG, 127.5);
  assert.equal(sampled.backdrop.overlayR, 127.5);
  assert.equal(sampled.backdrop.overlayB, 127.5);
  assert.equal(sampled.backdrop.shadowOverlayOpacity, 0.5);
  const result = applySnapshotToScene(backdropScene(), sampled);
  assert.equal(result.backdrop.patternColor, "#208080");
  assert.equal(result.backdrop.overlayColor, "#800080");
  assertSampling(tl, 2, b, "backdrop", null);
});

test("color keys retain unchanged RGB components between neighboring color edits", () => {
  for (const field of ["patternColor", "overlayColor"]) {
    const a = snapshotScene(backdropScene({ [field]: "#ffffff" }));
    const b = snapshotScene(backdropScene({ [field]: "#ff0000" }));
    const c = snapshotScene(backdropScene({ [field]: "#0000ff" }));
    const tl = timeline([frame(0, a), frame(2, diffSnapshot(a, b)), frame(4, diffSnapshot(b, c))], "smooth");
    for (const [time, color] of [[0, "#ffffff"], [1, "#ff8080"], [2, "#ff0000"], [3, "#800080"], [4, "#0000ff"]]) {
      const result = applySnapshotToScene(backdropScene(), sampleTimelineSnapshot(tl, time / 8, c));
      assert.equal(result.backdrop[field], color);
    }
  }
});

test("backdrop channels persist through JSON save/load, sparse merge and disabled textures", () => {
  const scene = backdropScene({ pattern: "dots", shadowOverlayId: "leaves", parallax: true });
  const a = snapshotScene(scene);
  const b = snapshotScene(backdropScene());
  let keys = upsertTimelineKeyframe([], 0, a, { easing: "easeOut" });
  keys = upsertTimelineKeyframe(keys, 4, diffSnapshot(a, b), { easing: "back" });
  keys = upsertTimelineKeyframe(keys, 4, { shots: {}, backdrop: { shadowOverlayOpacity: 0.8 } });
  assert.deepEqual(keys[1].out, { easing: "back" });
  scene.timeline = timeline(keys);
  const restored = JSON.parse(JSON.stringify(scene));
  for (const time of [0, 1, 3.999, 4, 8]) {
    const sampled = sampleTimelineSnapshot(scene.timeline, time / 8, snapshotScene(scene));
    const reloaded = sampleTimelineSnapshot(restored.timeline, time / 8, snapshotScene(restored));
    assert.deepEqual(reloaded, sampled);
    assert.equal(applySnapshotToScene(restored, reloaded).backdrop.pattern, time < 4 ? "dots" : "none");
  }
});

for (const patch of [
  { pattern: "dots" }, { patternColor: "#ff0000" }, { overlayColor: "#ff0000" },
  { parallax: true }, { shadowOverlayId: "stripes" }, { shadowOverlayMode: "underlay" },
  { shadowOverlayOpacity: 0.8 },
]) {
  test(`editing ${Object.keys(patch)[0]} at the playhead records a value equal to the live scene`, () => {
    const saved = useEditor.getState();
    const scene = backdropScene(patch);
    const initial = snapshotScene(backdropScene());
    scene.timeline = timeline([frame(0, initial, { easing: "easeIn" }), frame(4, snapshotScene(scene))]);
    useEditor.setState({ scene, autoKey: true, previewSnapshot: initial, previewTime: 0, past: [], future: [] });
    try {
      useEditor.getState().updateBackdrop(patch);
      const current = useEditor.getState();
      assert.deepEqual(current.scene.timeline.keyframes[0].out, { easing: "easeIn" });
      const rendered = applySnapshotToScene(current.scene, sampleTimelineSnapshot(current.scene.timeline, 0, snapshotScene(current.scene)));
      for (const [key, value] of Object.entries(patch)) assert.equal(rendered.backdrop[key], value);
      assert.equal(current.past.length, 1);
      current.undo();
      assert.deepEqual(useEditor.getState().scene.timeline, scene.timeline);
      useEditor.getState().redo();
      assert.deepEqual(useEditor.getState().scene.timeline, current.scene.timeline);
    } finally { useEditor.setState(saved); }
  });
}

test("backdrop edits respect disabled auto-key and do not key unrelated sampled values", () => {
  const saved = useEditor.getState();
  const scene = backdropScene();
  const initial = snapshotScene(scene);
  scene.timeline = timeline([frame(0, initial), frame(4, { backdrop: { patternScale: 32 } })]);
  const previewSnapshot = sampleTimelineSnapshot(scene.timeline, 2 / 8, initial);
  useEditor.setState({ scene, autoKey: false, previewSnapshot, previewTime: 2, past: [], future: [] });
  try {
    useEditor.getState().updateBackdrop({ pattern: "dots" });
    assert.deepEqual(useEditor.getState().scene.timeline, scene.timeline);
    useEditor.getState().setAutoKey(true);
    useEditor.getState().updateBackdrop({ pattern: "grid" });
    assert.deepEqual(useEditor.getState().scene.timeline.keyframes.find((key) => key.t === 2).state,
      { shots: {}, annotations: {}, backdrop: { pattern: "grid" } });
    assert.equal(useEditor.getState().scene.backdrop.patternScale, 16);
  } finally { useEditor.setState(saved); }
});
