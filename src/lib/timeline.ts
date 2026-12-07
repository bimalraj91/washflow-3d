import { clamp, monotone, range, smoothstep } from "./math";

/**
 * The whole film is driven by one number: story time p ∈ [0, 1]. Scroll
 * progress maps to it one-to-one, except at the interior-detail stop, where
 * story time holds still while the cabin is cleaned (see INTERIOR below).
 * Everything here is keyed in story time unless it says "raw".
 *
 * World layout: the tunnel runs along +x. The car faces +x.
 */
export const STATION = {
  gate: -8.5,
  rinse: -4,
  foam: 1,
  dry: 6,
  exit: 9.5,
  show: 14,
} as const;

/** Half the car's length plus a little spray reach. */
export const CAR_HALF = 2.5;

const CAR_KEYS: Array<[number, number]> = [
  [0.0, -26],
  [0.06, -20],
  [0.14, -10.8],
  [0.22, -6.6],
  [0.3, -4.2],
  [0.38, -1.7],
  [0.46, 0.5],
  [0.54, 2.7],
  [0.62, 5.2],
  [0.7, 8.6],
  [0.728, 11.0], // interior-detail stop (story time holds here)
  [0.77, 12.9],
  [0.815, 14],
  [1, 14],
];

export const carX = monotone(
  CAR_KEYS.map((k) => k[0]),
  CAR_KEYS.map((k) => k[1]),
);

/** Headlights are off on the first frame and fire up as soon as you scroll. */
export const IGNITION = 0.012;

/** Car yaw on the showroom turntable. */
export const carYaw = (p: number) => smoothstep(0.8, 0.93, p) * 0.62;

type V3 = [number, number, number];
const CAM_KEYS: Array<{ p: number; pos: V3; look: V3 }> = [
  { p: 0.0, pos: [-5.6, 1.05, 1.9], look: [-24, 0.9, 0] },
  // Stay inside the lane while the car approaches, so the gate frames it
  // instead of a post filling the lens.
  { p: 0.07, pos: [-6.6, 0.9, 1.7], look: [-18, 0.8, 0] },
  { p: 0.14, pos: [-4.6, 0.8, 2.3], look: [-10.6, 0.8, 0] },
  { p: 0.22, pos: [-2.0, 1.5, 6.4], look: [-6.4, 0.85, 0] },
  { p: 0.3, pos: [-0.4, 1.45, 6.2], look: [-4.2, 0.95, 0] },
  { p: 0.37, pos: [-8.6, 2.9, 5.4], look: [-2.4, 0.9, 0] },
  { p: 0.45, pos: [5.2, 1.35, 6.0], look: [0.8, 0.9, 0] },
  { p: 0.53, pos: [0.2, 5.4, 5.2], look: [2.7, 0.6, 0] },
  { p: 0.62, pos: [10.2, 1.25, 5.6], look: [5.6, 0.95, 0] },
  { p: 0.7, pos: [4.2, 1.9, 6.6], look: [7.9, 0.9, 0] },
  { p: 0.728, pos: [10.2, 1.6, 5.4], look: [11.2, 0.8, 0.4] },
  { p: 0.77, pos: [17.8, 1.4, 6.4], look: [12.2, 0.75, 0] },
  { p: 0.83, pos: [19.8, 1.75, 5.0], look: [14.0, 0.65, 0] },
  { p: 0.885, pos: [14.6, 2.2, 9.0], look: [14.0, 0.95, 1.4] },
  { p: 0.935, pos: [14.0, 1.95, 7.0], look: [14.0, 1.15, 3.6] },
];

/**
 * Horizontal frame offset (fraction of width): positive pushes the car to
 * the right when the chapter copy is on the left, negative the other way.
 */
const SHIFT_KEYS: Array<[number, number]> = [
  [0, 0.08],
  [0.07, 0.08],
  [0.145, 0.15],
  [0.2, 0],
  [0.3, -0.15],
  [0.38, 0],
  [0.467, 0.15],
  [0.55, 0],
  [0.637, -0.15],
  [0.72, 0],
  [0.81, 0.13],
  [0.88, 0],
  [1, 0],
];
export const frameShift = monotone(
  SHIFT_KEYS.map((k) => k[0]),
  SHIFT_KEYS.map((k) => k[1]),
);

const ps = CAM_KEYS.map((k) => k.p);
const axis = (key: "pos" | "look", i: number) => monotone(ps, CAM_KEYS.map((k) => k[key][i]));
const camTracks = [0, 1, 2].map((i) => axis("pos", i));
const lookTracks = [0, 1, 2].map((i) => axis("look", i));

export function cameraAt(p: number, pos: { set: (x: number, y: number, z: number) => void }, look: { set: (x: number, y: number, z: number) => void }) {
  pos.set(camTracks[0](p), camTracks[1](p), camTracks[2](p));
  look.set(lookTracks[0](p), lookTracks[1](p), lookTracks[2](p));
}

/** From here the camera stops following keys and dives into the laptop screen. */
export const SCREEN_DIVE: [number, number] = [0.935, 1];

/** 0→1→0 while any part of the car is under a station. */
export function stationActivity(x: number, station: number) {
  const d = x - station;
  return smoothstep(-CAR_HALF - 0.8, -CAR_HALF + 0.3, d) * (1 - smoothstep(CAR_HALF - 0.3, CAR_HALF + 0.8, d));
}

/** Laptop: rises 0.83→0.89, lid opens 0.875→0.93, screen boots 0.91→0.95. */
export const LAPTOP = {
  rise: [0.83, 0.89] as const,
  lid: [0.875, 0.93] as const,
  boot: [0.91, 0.95] as const,
  position: [STATION.show, 0, 3.7] as V3,
};

/**
 * The hand-off: the showroom car is scanned out top-down while the same car
 * scans into the dashboard on the laptop screen.
 */
export const CAR_SCAN = {
  out: [0.9, 0.94] as const,
  in: [0.915, 0.952] as const,
};

export type ChapterId = "hero" | "arrive" | "rinse" | "foam" | "dry" | "interior" | "done" | "screen";

// ---------------------------------------------------------------------------
// Interior-detail stop
// ---------------------------------------------------------------------------

/**
 * After the dryer the car pulls up (story time 0.728), the driver's door
 * opens and the camera moves into the cabin while it is vacuumed. Story time
 * eases to a halt over `ease` of raw scroll, holds for `width`, then eases
 * back in, so the rest of the film keeps its pacing.
 */
export const INTERIOR = { story: 0.728, width: 0.12, ease: 0.025 } as const;
const E = INTERIOR.ease;
const W = INTERIOR.width;
// Raw time spent outside the hold (each ramp counts half).
const OUTSIDE = 1 - W - E;
const RAW_START = INTERIOR.story * OUTSIDE + E / 2;
const RAW_END = RAW_START + W;
/** The hold, in raw scroll progress. */
export const INTERIOR_RAW: [number, number] = [RAW_START, RAW_END];

// ∫ smoothstep over [0, x] (normalised units).
const F = (x: number) => x * x * x - (x * x * x * x) / 2;

/** Raw scroll progress → story time. */
export function storyTime(raw: number) {
  const p = clamp(raw);
  let a = p;
  a -= E * F(clamp((p - (RAW_START - E)) / E));
  a -= clamp(p - RAW_START, 0, W);
  const x = clamp((p - RAW_END) / E);
  a -= E * (x - F(x));
  return a / OUTSIDE;
}

/** Story time → the first raw scroll progress that reaches it. */
export function rawTime(story: number) {
  if (story <= 0 || story >= 1) return story;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (storyTime(mid) < story) lo = mid;
    else hi = mid;
  }
  return hi;
}

/** 0 → 1 across the hold. */
export const interiorProgress = (raw: number) => range(raw, RAW_START, RAW_END);

/** Camera inside the hold, keyed on interior progress (car stopped at x = 11). */
const CABIN_KEYS: Array<{ t: number; pos: V3; look: V3 }> = [
  { t: 0, pos: [10.2, 1.6, 5.4], look: [11.2, 0.8, 0.4] },
  { t: 0.14, pos: [10.3, 1.35, 3.2], look: [11.2, 0.72, 0.2] },
  { t: 0.32, pos: [10.95, 1.12, 1.8], look: [11.8, 0.62, -0.15] },
  { t: 0.55, pos: [11.05, 1.18, 1.7], look: [10.6, 0.35, -0.05] },
  { t: 0.74, pos: [10.7, 1.2, 1.75], look: [9.9, 0.35, 0] },
  { t: 0.88, pos: [10.3, 1.4, 3.4], look: [11.1, 0.7, 0.2] },
  { t: 1, pos: [10.2, 1.6, 5.4], look: [11.2, 0.8, 0.4] },
];
const cts = CABIN_KEYS.map((k) => k.t);
const cabinPos = [0, 1, 2].map((i) => monotone(cts, CABIN_KEYS.map((k) => k.pos[i])));
const cabinLook = [0, 1, 2].map((i) => monotone(cts, CABIN_KEYS.map((k) => k.look[i])));

export function cabinCameraAt(t: number, pos: { set: (x: number, y: number, z: number) => void }, look: { set: (x: number, y: number, z: number) => void }) {
  pos.set(cabinPos[0](t), cabinPos[1](t), cabinPos[2](t));
  look.set(cabinLook[0](t), cabinLook[1](t), cabinLook[2](t));
}

/** Interior beats, on interior progress. */
export const CABIN = {
  door: { open: [0.03, 0.15] as const, close: [0.85, 0.96] as const },
  wandIn: [0.22, 0.3] as const,
  vacuum: [0.3, 0.76] as const,
  wandOut: [0.76, 0.84] as const,
};

// ---------------------------------------------------------------------------
// Chapters and stages (raw scroll progress, for the DOM)
// ---------------------------------------------------------------------------

const toRaw = (v: number) => (v < 0 || v > 1 ? v : rawTime(v));
const inHold = (t: number) => RAW_START + W * t;

const STORY_CHAPTERS: Array<{ id: ChapterId; from: number; to: number }> = [
  { id: "hero", from: -1, to: 0.065 },
  { id: "arrive", from: 0.1, to: 0.19 },
  { id: "rinse", from: 0.245, to: 0.35 },
  { id: "foam", from: 0.415, to: 0.52 },
  { id: "dry", from: 0.585, to: 0.69 },
  { id: "done", from: 0.765, to: 0.86 },
  { id: "screen", from: 0.945, to: 2 },
];

export const CHAPTERS: Array<{ id: ChapterId; from: number; to: number }> = [
  ...STORY_CHAPTERS.map((c) => ({ ...c, from: toRaw(c.from), to: toRaw(c.to) })),
  { id: "interior", from: inHold(0.26), to: inHold(0.8) },
];

/** Progress-rail stops (also used by the live job HUD). */
export const STAGES = [
  { label: "Arrival", at: toRaw(0.1), status: "Checked in", tone: "new" },
  { label: "Rinse", at: toRaw(0.245), status: "Washing · Bay 01", tone: "progress" },
  { label: "Foam", at: toRaw(0.415), status: "Snow foam", tone: "progress" },
  { label: "Dry", at: toRaw(0.585), status: "Drying · QC", tone: "waiting" },
  { label: "Interior", at: inHold(0.2), status: "Interior detail", tone: "progress" },
  { label: "Done", at: toRaw(0.765), status: "Completed · Paid", tone: "done" },
  { label: "Dashboard", at: toRaw(0.9), status: "Logged", tone: "done" },
] as const;
