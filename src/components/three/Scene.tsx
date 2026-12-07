"use client";

import { Suspense, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { EffectComposer, Bloom, Vignette, Noise, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import * as THREE from "three";
import { scroll, screenAnchor, type Quality } from "@/lib/store";
import { cabinCameraAt, cameraAt, frameShift, SCREEN_DIVE } from "@/lib/timeline";
import { damp, smoothstep } from "@/lib/math";
import { Car } from "./Car";
import { Tunnel } from "./Tunnel";
import { Stations } from "./Stations";
import { Laptop } from "./Laptop";

function Rig() {
  const v = useMemo(
    () => ({
      pos: new THREE.Vector3(),
      look: new THREE.Vector3(),
      dive: new THREE.Vector3(),
      cabPos: new THREE.Vector3(),
      cabLook: new THREE.Vector3(),
      center: new THREE.Vector3(),
      normal: new THREE.Vector3(),
      px: 0,
      py: 0,
    }),
    [],
  );

  useFrame((state, dt) => {
    const cam = state.camera as THREE.PerspectiveCamera;
    const aspect = state.size.width / state.size.height;
    // Interior stop: follow the cabin path, and widen the lens once inside
    // the door opening so seats, dash and floor fit.
    const I = scroll.interior;
    const inCabin = I > 0 && I < 1 ? smoothstep(0, 0.03, I) * (1 - smoothstep(0.97, 1, I)) : 0;
    const close = smoothstep(0.2, 0.32, I) * (1 - smoothstep(0.76, 0.88, I));
    const baseFov = aspect < 0.75 ? 56 : aspect < 1.15 ? 46 : 36;
    const fov = Math.round(THREE.MathUtils.lerp(baseFov, Math.max(baseFov, 54), close) * 10) / 10;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }

    const p = scroll.current;
    cameraAt(Math.min(p, SCREEN_DIVE[0]), v.pos, v.look);
    if (inCabin > 0) {
      cabinCameraAt(I, v.cabPos, v.cabLook);
      v.pos.lerp(v.cabPos, inCabin);
      v.look.lerp(v.cabLook, inCabin);
    }

    // Final beat: fly into the laptop screen until it frames the viewport.
    const f = smoothstep(SCREEN_DIVE[0], SCREEN_DIVE[1], p);
    if (f > 0 && screenAnchor.ready) {
      const tanH = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
      const fit = Math.max(screenAnchor.height / 2 / tanH, screenAnchor.width / 2 / (tanH * aspect)) * 1.2;
      v.center.fromArray(screenAnchor.center);
      v.normal.fromArray(screenAnchor.normal);
      // Frame slightly above centre so the caption below has room.
      v.dive.copy(v.center).addScaledVector(v.normal, fit);
      v.dive.y -= screenAnchor.height * 0.06;
      v.pos.lerp(v.dive, f);
      v.look.lerp(v.center.setY(v.center.y - screenAnchor.height * 0.06), f);
    }

    // Gentle pointer parallax on fine pointers; fades out for the dive.
    const fine = state.size.width >= 1024;
    v.px = damp(v.px, fine ? state.pointer.x : 0, 2.5, dt);
    v.py = damp(v.py, fine ? state.pointer.y : 0, 2.5, dt);
    const k = (1 - f) * (1 - close * 0.85);
    v.pos.x += v.px * 0.35 * k;
    v.pos.y += v.py * 0.18 * k;

    cam.position.copy(v.pos);
    cam.lookAt(v.look);

    // Slide the subject away from whichever side the copy is on (or upwards
    // on portrait screens, where copy sits at the bottom).
    // Interior copy sits on the left, so nudge the frame right while it shows.
    const shift = THREE.MathUtils.lerp(frameShift(p), 0.1, close) * (1 - f);
    const { width: W, height: H } = state.size;
    if (aspect < 0.9) cam.setViewOffset(W, H, 0, Math.abs(shift) * 0.9 * H, W, H);
    else cam.setViewOffset(W, H, -shift * W, 0, W, H);
  });

  return null;
}

/** Fires once the first frames are on screen so the loader can lift. */
function Ready() {
  const frames = useRef(0);
  useFrame(() => {
    frames.current++;
    if (frames.current === 4) window.dispatchEvent(new Event("wf:ready"));
  });
  return null;
}

function Studio() {
  // Reflections only: long soft strips overhead and a horizon band on each
  // side give the paint those clean showroom lines.
  return (
    <Environment resolution={256} frames={1}>
      {[-2.2, 0, 2.2].map((z) => (
        <Lightformer key={z} form="rect" intensity={4.5} position={[0, 6, z]} rotation-x={Math.PI / 2} scale={[16, 0.5, 1]} />
      ))}
      {[1, -1].map((s) => (
        <Lightformer key={s} form="rect" intensity={2.6} position={[0, 1.6, s * 14]} rotation-y={s > 0 ? Math.PI : 0} scale={[60, 1.1, 1]} />
      ))}
      <Lightformer form="rect" intensity={0.8} position={[16, 2, 0]} rotation-y={-Math.PI / 2} scale={[10, 3, 1]} color="#dfe8ff" />
      <Lightformer form="ring" color="#4fd8ff" intensity={5} scale={3} position={[8, 4, 9]} target={[0, 0, 0]} />
      <Lightformer form="ring" color="#a08cff" intensity={4} scale={3} position={[-9, 3, -8]} target={[0, 0, 0]} />
    </Environment>
  );
}

export function Scene({ quality }: { quality: Quality }) {
  return (
    <>
      <Rig />
      <Studio />
      <ambientLight intensity={0.18} />
      <hemisphereLight args={["#2a3550", "#000000", 0.8]} />
      <directionalLight position={[6, 9, 7]} intensity={1.6} color="#e8eeff" />
      <directionalLight position={[-4, 5, -9]} intensity={1.2} color="#9fb4ff" />

      <Tunnel quality={quality} />
      <Stations quality={quality} />
      {/* The loader lifts only once the car model is in. */}
      <Suspense fallback={null}>
        <Car quality={quality} />
        <Ready />
      </Suspense>
      <Laptop quality={quality} />

      <EffectComposer multisampling={quality === "high" ? 4 : 0}>
        <Bloom mipmapBlur intensity={0.85} luminanceThreshold={0.95} luminanceSmoothing={0.25} radius={0.72} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={0.28} darkness={0.72} />
        <Noise opacity={0.028} premultiply />
      </EffectComposer>
    </>
  );
}
