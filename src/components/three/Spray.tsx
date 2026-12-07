"use client";

import { useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mulberry32 } from "@/lib/math";

const vertex = /* glsl */ `
  attribute vec3 aDir;
  attribute float aSeed;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uLife;
  uniform float uSpeed;
  uniform float uGravity;
  uniform float uSize;
  uniform float uIntensity;
  uniform float uPixelRatio;
  uniform float uSplash;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    float life = uLife * (0.7 + 0.6 * fract(aSeed * 7.13));
    float t = fract(uTime / life + aSeed);
    float tt = t * life;
    vec3 p = position + aDir * uSpeed * tt;
    p.y -= 0.5 * uGravity * tt * tt;
    float hit = step(p.y, 0.03);
    p.y = max(p.y, 0.03);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float s = uSize * (0.55 + 0.9 * fract(aSeed * 13.7)) * (1.0 + hit * uSplash);
    gl_PointSize = s * uPixelRatio / max(0.2, -mv.z);
    vAlpha = uIntensity * smoothstep(0.0, 0.08, t) * (1.0 - t) * (1.0 - hit * 0.5);
    vColor = aColor;
  }
`;

const fragment = /* glsl */ `
  uniform float uSoftness;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = (1.0 - smoothstep(uSoftness, 0.5, d)) * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`;

export type Emitter = (rand: () => number) => { origin: [number, number, number]; dir: [number, number, number] };

type Props = {
  count: number;
  emit: Emitter;
  colors: string[];
  size: number;
  speed: number;
  life: number;
  gravity?: number;
  splash?: number;
  softness?: number;
  seed?: number;
  /** Called every frame; returns 0..1 strength. */
  intensity: () => number;
  additive?: boolean;
};

/**
 * GPU particle jets: every particle lives on a looping ballistic path computed
 * entirely in the vertex shader, so thousands cost almost nothing on the CPU.
 */
export function Spray({ count, emit, colors, size, speed, life, gravity = 9.8, splash = 1.5, softness = 0.05, seed = 1, intensity, additive = true }: Props) {
  const dpr = useThree((s) => s.viewport.dpr);

  const { geometry, material } = useMemo(() => {
    const rand = mulberry32(seed);
    const pos = new Float32Array(count * 3);
    const dir = new Float32Array(count * 3);
    const sd = new Float32Array(count);
    const col = new Float32Array(count * 3);
    const palette = colors.map((c) => new THREE.Color(c));
    for (let i = 0; i < count; i++) {
      const e = emit(rand);
      pos.set(e.origin, i * 3);
      dir.set(e.dir, i * 3);
      sd[i] = rand();
      const c = palette[Math.floor(rand() * palette.length)];
      col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aDir", new THREE.BufferAttribute(dir, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(sd, 1));
    g.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
    const m = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uLife: { value: life },
        uSpeed: { value: speed },
        uGravity: { value: gravity },
        uSize: { value: size },
        uIntensity: { value: 0 },
        uPixelRatio: { value: 1 },
        uSplash: { value: splash },
        uSoftness: { value: softness },
      },
    });
    return { geometry: g, material: m };
    // emit/colors are static per call site
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, seed]);

  useFrame((_, dt) => {
    const u = material.uniforms;
    const k = intensity();
    u.uIntensity.value = k;
    u.uPixelRatio.value = dpr;
    if (k > 0.001) u.uTime.value += Math.min(dt, 0.05);
  });

  return <points geometry={geometry} material={material} frustumCulled={false} visible />;
}

/** Helper: random unit-ish direction around a base vector. */
export function jitter(rand: () => number, base: [number, number, number], spread: number): [number, number, number] {
  const v = new THREE.Vector3(...base).normalize();
  v.x += (rand() - 0.5) * spread;
  v.y += (rand() - 0.5) * spread;
  v.z += (rand() - 0.5) * spread;
  v.normalize();
  return [v.x, v.y, v.z];
}
