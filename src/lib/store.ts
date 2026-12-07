/**
 * Mutable scroll state shared by the DOM overlays and the WebGL scene. It is
 * deliberately not React state: it changes every frame and nothing needs to
 * re-render because of it.
 */
export const scroll = {
  /** Raw progress from ScrollTrigger. */
  target: 0,
  /** Damped raw scroll progress (drives the DOM chapters and the rail). */
  raw: 0,
  /**
   * Story time the 3D film animates from. It follows `raw`, but holds still
   * while the interior is cleaned (see `storyTime` in the timeline).
   */
  current: 0,
  /** 0 → 1 across the interior-detail stop, otherwise 0 or 1. */
  interior: 0,
};

/** World-space anchor of the laptop screen, written by the laptop each frame. */
export const screenAnchor = {
  ready: false,
  center: [0, 0, 0] as [number, number, number],
  normal: [0, 0, 1] as [number, number, number],
  width: 1.36,
  height: 0.85,
};

export type Quality = "high" | "low";
