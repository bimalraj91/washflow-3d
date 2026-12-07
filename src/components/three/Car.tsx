"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { scroll, type Quality } from "@/lib/store";
import { carX, carYaw, stationActivity, STATION, CAR_SCAN, IGNITION } from "@/lib/timeline";
import { clamp, damp, lerp, range, smoothstep } from "@/lib/math";
import { buildCar, useCarGLTF, PAINT, PAINT_WET, WHEEL_R } from "./carModel";
import { shadowTexture } from "./textures";
import { Foam } from "./Foam";
import { CabinDetail } from "./CabinDetail";

/** Welcome-light flicker: two quick flashes, then the lamps settle to full. */
function ignitionCurve(t: number) {
  if (t < 0.07) return 1;
  if (t < 0.17) return 0.05;
  if (t < 0.24) return 0.85;
  if (t < 0.34) return 0.1;
  return 0.1 + 0.9 * smoothstep(0.34, 0.8, t);
}

// Headlamp positions in car space (the lamp strips sit either side of the nose).
const LAMP_X = 2.15;
const LAMP_Y = 0.7;
const LAMP_Z = 0.62;
const BEAM_LEN = 8;
const BEAM_TILT = 0.08;

/** Faint additive light shafts in the tunnel mist, brightest at the lamp. */
function makeBeamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    side: THREE.DoubleSide,
    uniforms: { uOpacity: { value: 0 }, uColor: { value: new THREE.Color("#d4ecff") } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        // Guarded: a NaN here would be smeared across the frame by bloom.
        float along = pow(clamp(vUv.y, 0.0, 1.0), 1.6);
        float facing = clamp(abs(dot(normalize(vN + 1e-5), normalize(vV + 1e-5))), 0.0, 1.0);
        float a = clamp(along * pow(facing, 1.5) * uOpacity, 0.0, 1.0);
        gl_FragColor = vec4(uColor * a, a);
      }`,
  });
}

export function Car({ quality }: { quality: Quality }) {
  const gltf = useCarGLTF();
  const car = useMemo(() => buildCar(gltf, "main"), [gltf]);
  const group = useRef<THREE.Group>(null);
  const lamps = useRef<Array<THREE.SpotLight | null>>([]);
  const ign = useRef({ on: false, t0: 0, level: 0 });
  const reduceMotion = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const beam = useMemo(() => ({ geo: new THREE.ConeGeometry(1.5, BEAM_LEN, 32, 1, true), mat: makeBeamMaterial() }), []);

  const shadow = useMemo(
    () => new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.9 }),
    [],
  );

  const lampTargets = useMemo(
    () =>
      [1, -1].map((s) => {
        const o = new THREE.Object3D();
        o.position.set(11, 0, s * 1.4);
        return o;
      }),
    [],
  );

  useFrame((state, dt) => {
    const p = scroll.current;
    const x = carX(p);
    const g = group.current;
    if (!g) return;
    g.position.x = x;
    g.rotation.y = carYaw(p);

    // Faint body bounce under the gantries; a 4 cm climb onto the turntable.
    const anyActive = Math.max(stationActivity(x, STATION.rinse), stationActivity(x, STATION.dry));
    g.position.y = 0.04 * smoothstep(9.2, 12.1, x) + Math.sin(performance.now() / 260) * 0.0025 * anyActive;
    g.updateMatrixWorld();

    car.spin(x / WHEEL_R);

    // Dusty → wet → spotless as the car moves through the stations.
    const rinsed = smoothstep(STATION.rinse - 1.5, STATION.rinse + 2.5, x);
    const dried = smoothstep(STATION.dry - 1, STATION.dry + 3, x);
    const wet = clamp(rinsed - dried);
    const clean = clamp(rinsed * 0.55 + dried * 0.45);
    if (car.dirt) {
      car.dirt.uDirt.value = 1 - dried;
      car.dirt.uCarX.value = x;
      car.dirt.uCarInv.value.copy(g.matrixWorld).invert();
    }
    const { paint, accent, head, brake } = car.mats;
    paint.color.copy(PAINT).lerp(PAINT_WET, wet * 0.5);
    paint.roughness = lerp(0.5, 0.2, clean) - wet * 0.08;
    paint.clearcoat = lerp(0.15, 1, clean);
    paint.clearcoatRoughness = lerp(0.4, 0.03, clean);
    paint.envMapIntensity = lerp(0.8, 1.9, clean);
    accent.clearcoat = paint.clearcoat;
    accent.roughness = lerp(0.5, 0.2, clean);

    // Ignition: dark on the first frame, flicker on once scrolling starts,
    // off again (quick fade) if you scroll back to the very top.
    const lit = ign.current;
    const now = state.clock.elapsedTime;
    if (p > IGNITION && !lit.on) {
      lit.on = true;
      lit.t0 = now;
    } else if (p <= IGNITION && lit.on) lit.on = false;
    if (!lit.on) lit.level = damp(lit.level, 0, 12, dt);
    else lit.level = reduceMotion ? Math.min(1, lit.level + dt * 3) : ignitionCurve(now - lit.t0);
    const L = lit.level;

    // Full beams while it drives, dimmed to DRLs once it's parked.
    const parked = smoothstep(0.8, 0.86, p);
    const drive = 1 - parked;
    head.emissiveIntensity = L * lerp(18, 2.6, parked);
    brake.emissiveIntensity = L * lerp(3, 0.9, parked);
    for (const l of lamps.current) if (l) l.intensity = L * drive * 120;
    beam.mat.uniforms.uOpacity.value = L * drive * 0.14;
    beam.mat.visible = L * drive > 0.002;

    // Scan out of the showroom (and into the laptop).
    const s = range(p, CAR_SCAN.out[0], CAR_SCAN.out[1]);
    car.scan.uScanY.value = s <= 0 ? 99 : lerp(1.5, -0.08, s);
    car.scan.uScanGlow.value = smoothstep(0, 0.06, s) * (1 - smoothstep(0.9, 1, s));
    shadow.opacity = 0.9 * (1 - smoothstep(0.6, 1, s));
    // Hide the model, not the group: the group carries lights, and changing
    // the light count mid-scroll would recompile every material.
    car.root.visible = s < 1;
  });

  return (
    <group ref={group} position={[carX(0), 0, 0]}>
      <primitive object={car.root} />

      {/* contact shadow */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 0]} material={shadow} renderOrder={1}>
        <planeGeometry args={[5.7, 2.75]} />
      </mesh>

      {/* twin headlamp beams: floor pools plus soft shafts */}
      {[1, -1].map((s, i) => (
        <group key={s}>
          <primitive object={lampTargets[i]} />
          <spotLight
            ref={(el) => {
              lamps.current[i] = el;
            }}
            position={[LAMP_X, LAMP_Y, s * LAMP_Z]}
            target={lampTargets[i]}
            angle={0.48}
            penumbra={0.85}
            distance={26}
            decay={1.5}
            color="#e4f3ff"
            intensity={0}
          />
          <mesh
            geometry={beam.geo}
            material={beam.mat}
            // Apex at the lamp, opening forward (+x) and dipping slightly.
            position={[LAMP_X + (BEAM_LEN / 2) * Math.cos(BEAM_TILT), LAMP_Y - (BEAM_LEN / 2) * Math.sin(BEAM_TILT), s * LAMP_Z]}
            rotation-z={Math.PI / 2 - BEAM_TILT}
            renderOrder={2}
            frustumCulled={false}
          />
        </group>
      ))}

      {car.shell && <Foam shell={car.shell} quality={quality} />}
      <CabinDetail car={car} quality={quality} />
    </group>
  );
}
