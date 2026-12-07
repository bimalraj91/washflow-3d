/**
 * The laptop dashboard is a fixed 1280×800 frame. The hero vehicle card is a
 * hole cut through the DOM so the live 3D render of the car (drawn in WebGL on
 * the screen behind it) shows through. Both sides read these numbers.
 */
export const DASH = { w: 1280, h: 800 } as const;

// Sidebar 220 + main padding 30 = 250; top padding 26 + header 56 + gap 20 = 102.
export const HERO = { x: 250, y: 102, w: 600, h: 360, r: 16 } as const;

/** CSS mask: everything opaque except a rounded-rect window over the hero. */
export function heroMask() {
  const { x, y, w, h, r } = HERO;
  const hole = `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${DASH.w}" height="${DASH.h}"><path fill-rule="evenodd" d="M0 0H${DASH.w}V${DASH.h}H0Z${hole}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
