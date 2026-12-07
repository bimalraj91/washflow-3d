"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { scroll, type Quality } from "@/lib/store";
import { CABIN } from "@/lib/timeline";
import { clamp, lerp, mulberry32, range, smoothstep } from "@/lib/math";
import type { BuiltCar } from "./carModel";

// Everything here is in car space: +x forward, y up, +z the camera side.
const CANISTER: [number, number, number] = [-0.2, 0, 2.5];
const OUTSIDE = new THREE.Vector3(0.75, 1.05, 1.85); // nozzle parked outside the door
const WAND_LEN = 1.2;
const DOOR_OPEN = 1.15; // ≈ 66°

/** Nozzle path while vacuuming: front to back, zig-zagging over seats and mats. */
function nozzleAt(t: number, out: THREE.Vector3) {
  return out.set(lerp(1.0, -1.45, t), 0.34 + 0.05 * Math.sin(t * Math.PI * 14), 0.3 + 0.28 * Math.sin(t * Math.PI * 7));
}

/** Dust motes spiralling up into the nozzle. */
function makeSuction(count: number) {
  const rand = mulberry32(41);
  const seed = new Float32Array(count);
  const ang = new Float32Array(count);
  const rad = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    seed[i] = rand();
    ang[i] = rand() * Math.PI * 2;
    rad[i] = 0.08 + rand() * 0.2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  g.setAttribute("aAng", new THREE.BufferAttribute(ang, 1));
  g.setAttribute("aRad", new THREE.BufferAttribute(rad, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uSize: { value: 9 }, uPR: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aAng;
      attribute float aRad;
      uniform float uTime;
      uniform float uOn;
      uniform float uSize;
      uniform float uPR;
      varying float vA;
      void main() {
        float t = fract(uTime * 1.7 + aSeed);
        float k = 1.0 - t;
        float a = aAng + t * 5.0;
        vec3 p = vec3(cos(a) * aRad * k * k, -0.02 - 0.2 * k * (0.4 + 0.6 * aSeed), sin(a) * aRad * k * k);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uPR * (0.5 + aSeed) / max(0.1, -mv.z);
        vA = uOn * sin(3.14159 * t);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = clamp((1.0 - smoothstep(0.1, 0.5, d)) * vA, 0.0, 1.0);
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(1.0, 0.94, 0.84) * a, a);
      }`,
  });
  return { g, m };
}

/**
 * The interior-detail stop: the near front door swings open, a vacuum wand
 * works front to back over the cabin and the dust clears behind it.
 */
export function CabinDetail({ car, quality }: { car: BuiltCar; quality: Quality }) {
  const dpr = useThree((s) => s.viewport.dpr);
  const root = useRef<THREE.Group>(null);
  const tool = useRef<THREE.Group>(null);
  const wand = useRef<THREE.Mesh>(null);
  const nozzle = useRef<THREE.Group>(null);
  const hose = useRef<THREE.Mesh>(null);
  const dome = useRef<THREE.PointLight>(null);
  const work = useRef<THREE.PointLight>(null);

  const mats = useMemo(
    () => ({
      body: new THREE.MeshPhysicalMaterial({ color: "#1a1d24", metalness: 0.4, roughness: 0.35, clearcoat: 0.6 }),
      ring: new THREE.MeshBasicMaterial({ color: new THREE.Color("#4fd8ff").multiplyScalar(3), toneMapped: false }),
      metal: new THREE.MeshStandardMaterial({ color: "#8d94a1", metalness: 0.9, roughness: 0.5 }),
      hose: new THREE.MeshStandardMaterial({ color: "#16181d", metalness: 0.1, roughness: 0.55 }),
      head: new THREE.MeshStandardMaterial({ color: "#0d0f13", metalness: 0.3, roughness: 0.5 }),
    }),
    [],
  );
  const suction = useMemo(() => makeSuction(quality === "high" ? 220 : 90), [quality]);
  const wandGeo = useMemo(() => new THREE.CylinderGeometry(0.016, 0.016, 1, 12).translate(0, 0.5, 0), []);
  const hoseCurve = useMemo(
    () => new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]),
    [],
  );
  const v = useMemo(
    () => ({
      n: new THREE.Vector3(),
      g: new THREE.Vector3(),
      a: new THREE.Vector3(),
      d: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      Y: new THREE.Vector3(0, 1, 0),
    }),
    [],
  );

  useEffect(
    () => () => {
      hose.current?.geometry.dispose();
    },
    [],
  );

  useFrame((_, dt) => {
    const I = scroll.interior;
    const r = root.current;
    if (!r) return;
    const inHold = I > 0 && I < 1;
    r.visible = inHold;

    // Door.
    const open = smoothstep(CABIN.door.open[0], CABIN.door.open[1], I) * (1 - smoothstep(CABIN.door.close[0], CABIN.door.close[1], I));
    car.door(open * DOOR_OPEN);

    // Clean front: everything ahead of it (car-space x) is clean.
    const vt = range(I, CABIN.vacuum[0], CABIN.vacuum[1]);
    if (car.dirt) car.dirt.uVacX.value = I <= CABIN.vacuum[0] ? 9 : lerp(1.25, -1.95, vt);

    // Lights stay mounted (intensity 0 when idle): toggling a light's
    // visibility changes the light count and recompiles every material.
    if (dome.current) dome.current.intensity = open * 4;
    if (work.current) work.current.intensity = 0;
    if (!inHold) return;

    // Nozzle: in through the door, sweep, back out.
    const inT = smoothstep(CABIN.wandIn[0], CABIN.wandIn[1], I);
    const outT = smoothstep(CABIN.wandOut[0], CABIN.wandOut[1], I);
    const show = inT * (1 - outT);
    if (tool.current) tool.current.visible = show > 0.001;
    if (work.current) work.current.intensity = show * 0.8;
    nozzleAt(clamp(vt), v.n);
    if (outT > 0) v.n.lerp(OUTSIDE, outT);
    else v.n.lerpVectors(OUTSIDE, v.n, inT);

    // The wand runs from the nozzle out through the door opening.
    v.a.set(clamp(v.n.x + 0.35, -0.7, 0.55), 0.86, 1.25);
    v.d.subVectors(v.a, v.n).normalize();
    v.g.copy(v.n).addScaledVector(v.d, WAND_LEN);
    if (wand.current) {
      wand.current.position.copy(v.n);
      wand.current.quaternion.setFromUnitVectors(v.Y, v.d);
      wand.current.scale.set(1, WAND_LEN, 1);
    }
    if (nozzle.current) {
      nozzle.current.position.copy(v.n);
      nozzle.current.rotation.y = Math.atan2(-v.d.z, v.d.x);
    }
    if (work.current) work.current.position.set(v.n.x, v.n.y + 0.25, v.n.z + 0.1);

    // Hose: canister → sag → wand grip, rebuilt each frame (a few hundred verts).
    const pts = hoseCurve.points;
    pts[0].set(CANISTER[0], 0.62, CANISTER[2]);
    pts[1].set(lerp(CANISTER[0], v.g.x, 0.35), 0.28, lerp(CANISTER[2], v.g.z, 0.35) + 0.15);
    pts[2].set(lerp(CANISTER[0], v.g.x, 0.75), lerp(0.3, v.g.y, 0.6), lerp(CANISTER[2], v.g.z, 0.75) + 0.1);
    pts[3].copy(v.g);
    if (hose.current) {
      hose.current.geometry.dispose();
      hose.current.geometry = new THREE.TubeGeometry(hoseCurve, 48, 0.028, 8, false);
    }

    const u = suction.m.uniforms;
    u.uTime.value += Math.min(dt, 0.05);
    u.uOn.value = vt > 0 && vt < 1 ? show : 0;
    u.uPR.value = dpr;
  });

  return (
    <>
      {/* cabin dome light while the door is open, and a work light on the nozzle */}
      <pointLight ref={dome} position={[0.0, 1.0, 0.1]} intensity={0} distance={3.2} decay={2} color="#ffe7c9" />
      <pointLight ref={work} intensity={0} distance={1.0} decay={2} color="#e8f4ff" />

      <group ref={root} visible={false}>
        {/* vacuum canister on the floor beside the door */}
        <group position={CANISTER}>
          <mesh position={[0, 0.27, 0]} material={mats.body}>
            <cylinderGeometry args={[0.2, 0.22, 0.5, 40]} />
          </mesh>
          <mesh position={[0, 0.55, 0]} material={mats.head}>
            <cylinderGeometry args={[0.17, 0.2, 0.08, 40]} />
          </mesh>
          <mesh position={[0, 0.4, 0]} rotation-x={Math.PI / 2} material={mats.ring}>
            <torusGeometry args={[0.205, 0.006, 8, 64]} />
          </mesh>
          <mesh position={[0, 0.6, 0]} material={mats.metal}>
            <cylinderGeometry args={[0.03, 0.03, 0.06, 16]} />
          </mesh>
        </group>

        <group ref={tool} visible={false}>
          <mesh ref={hose} material={mats.hose}>
            <bufferGeometry />
          </mesh>
          <mesh ref={wand} geometry={wandGeo} material={mats.metal} />
          <group ref={nozzle}>
            <mesh position={[0, 0.015, 0]} material={mats.head}>
              <boxGeometry args={[0.07, 0.03, 0.2]} />
            </mesh>
            <mesh position={[0, -0.002, 0]} material={mats.ring}>
              <boxGeometry args={[0.072, 0.004, 0.19]} />
            </mesh>
            <points geometry={suction.g} material={suction.m} frustumCulled={false} />
          </group>
        </group>
      </group>
    </>
  );
}
