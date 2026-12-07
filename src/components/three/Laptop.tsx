"use client";

import { Suspense, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { scroll, screenAnchor, type Quality } from "@/lib/store";
import { LAPTOP } from "@/lib/timeline";
import { range, smoothstep } from "@/lib/math";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { DASH, HERO } from "@/components/dashboard/layout";
import { ScreenCar } from "./ScreenCar";

// Laptop dimensions (oversized: it is a sculpture in the showroom, not a prop).
const W = 1.5;
const D = 1.0;
const BASE_T = 0.05;
const LID_H = 0.98;
const SCREEN = { w: 1.38, h: 0.8625 }; // 16:10
const PX = DASH;
const PLINTH_H = 0.78;

// The live car render sits exactly behind the dashboard's hero card, with a
// few pixels of bleed so sub-pixel drift between DOM and WebGL never shows.
const K = SCREEN.w / PX.w;
const SCREEN_Y = LID_H / 2 + 0.01;
const HERO_POS: [number, number, number] = [
  (HERO.x + HERO.w / 2 - PX.w / 2) * K,
  SCREEN_Y + (PX.h / 2 - (HERO.y + HERO.h / 2)) * K,
  0.003,
];
const HERO_SIZE: [number, number] = [(HERO.w + 8) * K, (HERO.h + 8) * K];

export function Laptop({ quality }: { quality: Quality }) {
  // A stable portal target: without it drei's <Html> rebuilds its React root
  // when the canvas event target attaches, and the old root's deferred
  // unmount wipes the new one, leaving the screen blank.
  const [portal] = useState(() => ({ current: document.getElementById("wf-html") as HTMLElement }));
  const root = useRef<THREE.Group>(null);
  const lid = useRef<THREE.Group>(null);
  const screen = useRef<THREE.Mesh>(null);
  const html = useRef<HTMLDivElement>(null);
  const glow = useRef<THREE.MeshBasicMaterial>(null);

  const mats = useMemo(
    () => ({
      shell: new THREE.MeshPhysicalMaterial({ color: "#23262e", metalness: 0.9, roughness: 0.32, clearcoat: 0.3, envMapIntensity: 1.2 }),
      deck: new THREE.MeshStandardMaterial({ color: "#16181e", metalness: 0.8, roughness: 0.45 }),
      keys: new THREE.MeshStandardMaterial({ color: "#0a0b0e", metalness: 0.2, roughness: 0.7 }),
      bezel: new THREE.MeshStandardMaterial({ color: "#030305", metalness: 0.2, roughness: 0.2 }),
      plinth: new THREE.MeshPhysicalMaterial({ color: "#0d0f15", metalness: 0.5, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1 }),
    }),
    [],
  );

  const v = useMemo(() => ({ a: new THREE.Vector3(), n: new THREE.Vector3(), q: new THREE.Quaternion() }), []);

  useFrame(() => {
    const p = scroll.current;
    const r = root.current;
    if (!r) return;
    const rise = smoothstep(LAPTOP.rise[0], LAPTOP.rise[1], p);
    r.visible = p > LAPTOP.rise[0] - 0.01;
    r.position.y = THREE.MathUtils.lerp(-1.9, 0, rise);

    const open = smoothstep(LAPTOP.lid[0], LAPTOP.lid[1], p);
    if (lid.current) lid.current.rotation.x = THREE.MathUtils.lerp(Math.PI / 2 - 0.02, -0.2, open);

    const boot = range(p, LAPTOP.boot[0], LAPTOP.boot[1]);
    if (glow.current) glow.current.color.setRGB(0.004, 0.006, 0.01).multiplyScalar(0.5 + boot * 1.5);
    if (html.current) {
      html.current.style.opacity = String(boot);
      html.current.style.visibility = boot > 0.001 ? "visible" : "hidden";
      html.current.dataset.live = boot > 0.6 ? "true" : "false";
    }

    // Publish where the screen is so the camera can dive into it.
    const s = screen.current;
    if (s) {
      s.getWorldPosition(v.a);
      s.getWorldQuaternion(v.q);
      v.n.set(0, 0, 1).applyQuaternion(v.q);
      screenAnchor.center = [v.a.x, v.a.y, v.a.z];
      screenAnchor.normal = [v.n.x, v.n.y, v.n.z];
      screenAnchor.width = SCREEN.w;
      screenAnchor.height = SCREEN.h;
      screenAnchor.ready = true;
    }
  });

  const hingeZ = -D / 2 + 0.02;
  const deckY = PLINTH_H + BASE_T;

  return (
    <group ref={root} position={LAPTOP.position} visible={false}>
      {/* plinth */}
      <RoundedBox args={[2.1, PLINTH_H, 1.45]} radius={0.04} smoothness={4} position={[0, PLINTH_H / 2, 0]} material={mats.plinth} />

      {/* base */}
      <RoundedBox args={[W, BASE_T, D]} radius={0.02} smoothness={4} position={[0, PLINTH_H + BASE_T / 2, 0]} material={mats.shell} />
      <mesh position={[0, deckY + 0.001, -0.08]} rotation-x={-Math.PI / 2} material={mats.keys}>
        <planeGeometry args={[W * 0.86, D * 0.42]} />
      </mesh>
      {/* key grid */}
      {Array.from({ length: 5 }, (_, row) =>
        Array.from({ length: 14 }, (_, col) => (
          <mesh
            key={`${row}-${col}`}
            position={[-W * 0.4 + col * (W * 0.8 / 13), deckY + 0.004, -0.27 + row * 0.085]}
            material={mats.deck}
          >
            <boxGeometry args={[0.072, 0.006, 0.066]} />
          </mesh>
        )),
      )}
      <mesh position={[0, deckY + 0.001, 0.3]} rotation-x={-Math.PI / 2} material={mats.deck}>
        <planeGeometry args={[0.46, 0.26]} />
      </mesh>

      {/* lid */}
      <group ref={lid} position={[0, deckY + 0.012, hingeZ]} rotation-x={Math.PI / 2}>
        <RoundedBox args={[W, LID_H, 0.028]} radius={0.012} smoothness={4} position={[0, LID_H / 2, -0.014]} material={mats.shell} />
        <mesh position={[0, LID_H / 2, 0.001]} material={mats.bezel}>
          <planeGeometry args={[W - 0.03, LID_H - 0.03]} />
        </mesh>
        <mesh ref={screen} position={[0, SCREEN_Y, 0.002]}>
          <planeGeometry args={[SCREEN.w, SCREEN.h]} />
          <meshBasicMaterial ref={glow} color="#0a1018" toneMapped={false} />
        </mesh>
        <Suspense fallback={null}>
          <ScreenCar quality={quality} position={HERO_POS} size={HERO_SIZE} />
        </Suspense>
        <Html
          transform
          portal={portal}
          position={[0, SCREEN_Y, 0.004]}
          distanceFactor={(SCREEN.w * 400) / PX.w}
          zIndexRange={[4, 0]}
          pointerEvents="none"
          style={{ width: PX.w, height: PX.h }}
        >
          <div ref={html} style={{ width: PX.w, height: PX.h, opacity: 0, visibility: "hidden" }} aria-hidden="true">
            <Dashboard />
          </div>
        </Html>
      </group>
    </group>
  );
}
