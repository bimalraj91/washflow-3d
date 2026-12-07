"use client";

import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // uv.y runs from the nozzle (0) to the far end (1); the fan opens with it.
    vec3 p = vec3((uv.x - 0.5) * uSpread * (0.04 + uv.y), uv.y * uLength, 0.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const fragment = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uIntensity;
  uniform vec3 uColor;
  float h(float n) { return fract(sin(n) * 43758.5453); }
  float n1(float x) { float i = floor(x); float f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
  void main() {
    float u = vUv.x;
    float v = vUv.y;
    // Streaks: thin jets fanning out, broken up as they travel.
    float lanes = n1(u * 46.0) * 0.7 + n1(u * 120.0) * 0.3;
    float flow = n1(u * 31.0 + floor(v * 9.0 - uTime * 18.0) * 7.0);
    float streak = smoothstep(0.45, 0.95, lanes) * (0.45 + 0.55 * flow);
    float edge = 1.0 - min(1.0, pow(abs(u - 0.5) * 2.0, 2.0));
    float fade = smoothstep(0.0, 0.06, v) * pow(clamp(1.0 - v, 0.0, 1.0), 0.6);
    float a = streak * edge * fade * uIntensity * 0.55;
    if (a < 0.003) discard;
    gl_FragColor = vec4(uColor * a, a);
  }
`;

type V3 = [number, number, number];
export type Fan = { position: V3; dir: V3; width: V3; length: number; spread: number };

function basis(dir: V3, width: V3) {
  const y = new THREE.Vector3(...dir).normalize();
  const x = new THREE.Vector3(...width);
  x.addScaledVector(y, -x.dot(y)).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/**
 * Flat, streaky sheets of water from each nozzle. Additive and depth-tested,
 * so the car body occludes the far side naturally.
 */
export function WaterFans({ fans, color, intensity }: { fans: Fan[]; color: string; intensity: () => number }) {
  const quats = useMemo(() => fans.map((f) => basis(f.dir, f.width)), [fans]);
  const geometry = useMemo(() => new THREE.PlaneGeometry(1, 1, 1, 12).translate(0.5, 0.5, 0), []);
  const mats = useMemo(
    () =>
      fans.map(
        (f, i) =>
          new THREE.ShaderMaterial({
            vertexShader: `uniform float uSpread; uniform float uLength;\n${vertex}`,
            fragmentShader: fragment,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            uniforms: {
              uTime: { value: i * 1.37 },
              uIntensity: { value: 0 },
              uColor: { value: new THREE.Color(color) },
              uSpread: { value: f.spread },
              uLength: { value: f.length },
            },
          }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useFrame((_, dt) => {
    const k = intensity();
    for (const m of mats) {
      m.uniforms.uIntensity.value = k;
      if (k > 0.001) m.uniforms.uTime.value += Math.min(dt, 0.05);
    }
  });

  return (
    <group>
      {fans.map((f, i) => (
        <mesh key={i} geometry={geometry} material={mats[i]} position={f.position} quaternion={quats[i]} frustumCulled={false} />
      ))}
    </group>
  );
}
