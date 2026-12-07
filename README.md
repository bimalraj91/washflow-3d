# WashFlow 3D

A scroll-driven 3D single-page site for WashFlow. A photoreal car drives into a wash tunnel, gets a high-pressure rinse, snow foam and an air dry, and parks on a showroom turntable. A laptop rises, the car is scanned out of the showroom and into the laptop, and the camera dives into the screen: the same car, rendered live, sitting in the WashFlow dashboard next to the day's numbers.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
```

Other scripts: `npm run lint` and `npm run typecheck`.

## How it works

- **One number drives everything.** Scroll progress across the story section (0 → 1) lives in `src/lib/store.ts`. It is damped on the GSAP ticker; Lenis provides the smooth scrolling. Both the WebGL scene and the DOM overlays read from it.
- **The timeline lives in `src/lib/timeline.ts`.** It holds the station positions, the car path, the camera keyframes, the frame offsets that keep the car clear of the copy, the chapter windows and the HUD stages. Retime the whole film from here.
- **The car is a glTF model** (`public/models/car.glb`, about 3 MB). Loading and material setup live in `carModel.ts`:
  - The model was re-packed with meshopt geometry. It keeps its original KTX2 textures.
  - Both decoders are served locally from `public/basis/`, with no CDN.
  - On load the car is turned to face down the tunnel, the front wheels are straightened, and the wheels spin with distance travelled.
  - Paint, glass and rims are re-tuned to the palette.
- **Everything else is built in code:**
  - **Dirt:** a car-space shader patch on the paint, glass and rims. It rinses off per pixel as the car passes the rinse arch.
  - **Foam** (`Foam.tsx`): the model's exterior panels, merged into one skin. The skin is pushed out by a noise field and swept on and off front-to-back.
  - **Water** (`Spray.tsx`, `WaterFans.tsx`): GPU particle jets plus streaky additive water sheets.
  - **Laptop** (`Laptop.tsx`): procedural, with the real DOM dashboard (`components/dashboard`) mounted on screen through drei `<Html transform>`.
- **The car inside the laptop.**
  - The dashboard's hero card is a window: a CSS mask cut through the DOM. `components/dashboard/layout.ts` holds the card's position.
  - Behind that window, `ScreenCar.tsx` renders a second copy of the car into a texture on the screen, in its own small inspection-bay scene.
  - During the hand-off (`CAR_SCAN` in the timeline), a glowing scan plane removes the showroom car top-down while the screen copy builds in.
- **The interior stop** (between the dryer and the turntable).
  - The car parks and story time holds while you keep scrolling. `INTERIOR` in the timeline sets where and for how long. `storyTime()` maps scroll to story time, and `scroll.interior` runs 0 → 1 across the hold.
  - The DOM chapters and rail follow raw scroll. The 3D film follows story time.
  - `CabinDetail.tsx` opens the front door on the camera side and moves the camera into the cabin (`cabinCameraAt`). A vacuum wand sweeps the cabin front to back.
  - Cabin dust is a second shader patch on the seats, mats and dash. It clears behind the nozzle (`uVacX`).
- **Quality tiers.** Screens under 820px wide, or with 4 or fewer CPU cores, get fewer particles, a lower-resolution floor reflection and no MSAA. Rendering stops entirely once the story scrolls out of view.

## Dev tip

In development, `?p=0.47` freezes the film at a raw scroll value (0.635 to 0.755 is the interior stop). Useful for tuning a single shot. It is ignored in production builds.

## Notes

- `reactStrictMode` is off: StrictMode's dev double-mount breaks drei `<Html>`'s internal React root. Production behaviour is unaffected.
- All product data on screen is demo data. Set `NEXT_PUBLIC_SITE_URL` for canonical and Open Graph URLs.
- If you change the dashboard layout, keep `HERO` in `components/dashboard/layout.ts` in step with the CSS. The WebGL car plane is positioned from it.
- Car model: "Car Concept" by Eric Chadwick / Darmstadt Graphics Group, from the Khronos glTF sample assets, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The credit is in the site footer; keep it if you keep the model.
