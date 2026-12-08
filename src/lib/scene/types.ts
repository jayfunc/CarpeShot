export type Tool =
  | "select"
  | "text"
  | "rect"
  | "ellipse"
  | "arrow"
  | "pen"
  | "blur"
  | "pixelate";

export type Background =
  | { type: "solid"; color: string }
  | { type: "gradient"; from: string; to: string; angle: number }
  | { type: "mesh"; preset: string; colors?: [string, string, string] }
  | { type: "image"; src: string }
  | { type: "none" };

export type DeviceCategory =
  | "phone"
  | "tablet"
  | "laptop"
  | "desktop"
  | "monitor"
  | "watch"
  | "tv";

export type NotchKind = "island" | "notch" | "hole" | "dot" | "none";

export interface ShotDevice {
  id: string;
  color: string;
  orientation: "portrait" | "landscape";
}

export type FrameKind =
  | "none"
  | "chrome"
  | "chrome-dark"
  | "windows"
  | "windows-dark";

export interface Shadow {
  enabled: boolean;
  blur: number;
  opacity: number;
  offsetY: number;
  offsetX?: number;
}

export type PatternId = "none" | "dots" | "grid" | "lines" | "cross";

export interface BackdropSettings {
  vignette: number;
  pattern: PatternId;
  patternOpacity: number;
  patternScale: number;
  patternColor: string;
  overlayColor: string;
  overlayOpacity: number;
  blur: number;
  saturation: number;
  opacity: number;
  shadowOverlayId: string;
  shadowOverlayOpacity: number;
  shadowOverlayMode: "overlay" | "underlay";
  parallax: boolean;
}

export type EasingId = "linear" | "easeIn" | "easeOut" | "smooth" | "back";

export type EnterExitPreset = "fade" | "rise" | "drop" | "left" | "right";

/** Clip-like visibility window for an element, in scene seconds. */
export interface ElementTiming {
  in: number;
  out: number;
  enter?: EnterExitPreset;
  exit?: EnterExitPreset;
  enterDuration?: number;
  exitDuration?: number;
}

export interface ShotAnimValues {
  x: number;
  y: number;
  zoom: number;
  rotation: number;
  radius: number;
  tiltX: number;
  tiltY: number;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  shadowOpacity: number;
  opacity: number;
}

export interface AnnotationAnimValues {
  x: number;
  y: number;
  rotation: number;
  tiltX?: number;
  tiltY?: number;
  width?: number;
  height?: number;
  fontSize?: number;
  strokeWidth?: number;
  strength?: number;
  opacity?: number;
}

export interface BackdropAnimValues {
  vignette: number;
  blur: number;
  saturation: number;
  opacity: number;
  patternOpacity: number;
  patternScale: number;
  overlayOpacity: number;
  noise: number;
  artboardRadius: number;
  pattern?: PatternId;
  patternR?: number;
  patternG?: number;
  patternB?: number;
  overlayR?: number;
  overlayG?: number;
  overlayB?: number;
  shadowOverlayId?: string;
  shadowOverlayOpacity?: number;
  shadowOverlayMode?: "overlay" | "underlay";
  parallax?: boolean;
  /** Gradient/solid colours split into RGB channels so keyframes can interpolate them. */
  bgFromR?: number;
  bgFromG?: number;
  bgFromB?: number;
  bgToR?: number;
  bgToG?: number;
  bgToB?: number;
  /** Background type and image source switch discretely at keyframes. */
  bgType?: Background["type"];
  bgSrc?: string;
  bgAngle?: number;
  bgMesh1R?: number;
  bgMesh1G?: number;
  bgMesh1B?: number;
  bgMesh2R?: number;
  bgMesh2G?: number;
  bgMesh2B?: number;
  bgMesh3R?: number;
  bgMesh3G?: number;
  bgMesh3B?: number;
}

export interface AnimSnapshot {
  shots: Record<string, ShotAnimValues>;
  annotations?: Record<string, AnnotationAnimValues>;
  backdrop?: BackdropAnimValues;
}

export interface KeyframeEasing {
  /** Easing for the segment starting at this keyframe. Falls back to the timeline default. */
  easing?: EasingId;
  /** Per-channel overrides, keyed by `kind:id:prop` (e.g. `shot:abc:x`). */
  channels?: Record<string, EasingId>;
}

export interface TimelineKeyframe {
  t: number;
  /** Sparse at runtime: only changed channels are stored; missing ones inherit the static value. */
  state: AnimSnapshot;
  out?: KeyframeEasing;
}

export interface SceneTimeline {
  duration: number;
  loop: boolean;
  easing?: EasingId;
  keyframes: TimelineKeyframe[];
}

export interface Shot {
  id: string;
  src: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  frame: FrameKind;
  /** Browser tab / window title; falls back to the shot name when empty. */
  frameTitle?: string;
  /** Browser address bar text; falls back to a default URL when empty. */
  frameUrl?: string;
  shadow: Shadow;
  visible: boolean;
  opacity?: number;
  device?: ShotDevice;
  rotation?: number;
  skewX?: number;
  tilt?: { rx: number; ry: number };
  zoom?: number;
  video?: { src: string; aspect?: number; duration?: number };
  timing?: ElementTiming;
}

interface NodeBase {
  id: string;
  /** Custom layer name; falls back to a label derived from the content. */
  name?: string;
  x: number;
  y: number;
  rotation?: number;
  tilt?: { rx: number; ry: number };
  visible?: boolean;
  opacity?: number;
  timing?: ElementTiming;
}

export interface TextNode extends NodeBase {
  type: "text";
  text: string;
  fontSize: number;
  fontFamily: string;
  fontWeight: number;
  color: string;
  align: "left" | "center" | "right";
  width: number;
}

export interface CodeNode extends NodeBase {
  type: "code";
  code: string;
  language: string;
  fontSize: number;
  width: number;
  theme: string;
  fontFamily?: string;
  showLineNumbers?: boolean;
  diff?: boolean;
}

export interface SocialQuote {
  displayName: string;
  handle: string;
  text: string;
}

export interface SocialNode extends NodeBase {
  type: "social";
  platform: "x" | "bluesky";
  displayName: string;
  handle: string;
  avatar?: string;
  text: string;
  date: string;
  image?: string;
  imageAspect?: number;
  quote?: SocialQuote;
  reply?: { displayName: string; handle: string; text: string };
  theme: "light" | "dark";
  width: number;
}

export interface RectNode extends NodeBase {
  type: "rect";
  width: number;
  height: number;
  color: string;
  strokeWidth: number;
  filled: boolean;
  radius: number;
}

export interface EllipseNode extends NodeBase {
  type: "ellipse";
  width: number;
  height: number;
  color: string;
  strokeWidth: number;
  filled: boolean;
}

export interface ArrowNode extends NodeBase {
  type: "arrow";
  points: number[];
  color: string;
  strokeWidth: number;
}

export interface DrawNode extends NodeBase {
  type: "draw";
  points: number[];
  color: string;
  strokeWidth: number;
}

export interface RedactionNode extends NodeBase {
  type: "redaction";
  width: number;
  height: number;
  mode: "blur" | "pixelate";
  strength: number;
}

export type Annotation =
  | TextNode
  | CodeNode
  | SocialNode
  | RectNode
  | EllipseNode
  | ArrowNode
  | DrawNode
  | RedactionNode;

export interface Artboard {
  width: number;
  height: number;
  radius: number;
  background: Background;
  noise: number;
}

export interface Scene {
  version: 1;
  artboard: Artboard;
  shots: Shot[];
  annotations: Annotation[];
  /** Unified bottom-to-top stacking order of shot/annotation ids. Missing ids fall back to shots-then-annotations. */
  order?: string[];
  backdrop?: BackdropSettings;
  timeline?: SceneTimeline;
}

export type SelectionKind = "shot" | "annotation" | null;
